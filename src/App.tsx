import { Suspense, useState, useEffect, useCallback, useRef, useMemo, lazy } from 'react';
import ProjectModal from './components/ProjectModal';
import { ThemeProvider } from './components/ThemeContext';
import { RoboticsF1Loader, AKLoaderPhase } from './components/world/RoboticsF1Loader';
import { PROJECTS, ProjectItem } from './data/projects';
import type { StationId } from './components/world/journeySpline';
import { getDeviceProfile } from './utils/deviceTier';

const MedTechRoverWorld = lazy(() => import('./components/MedTechRoverWorld'));
const ClassicPortfolioView = lazy(() => import('./components/ClassicPortfolioView'));

const VALID_SECTIONS = new Set<StationId>([
  'about',
  'research',
  'education',
  'experience',
  'projects',
  'contact',
]);

function parseInitialNavigation(): {
  forcedView: '2d' | '3d' | null;
  section: StationId | null;
  project: ProjectItem | null;
} {
  if (typeof window === 'undefined') {
    return { forcedView: null, section: null, project: null };
  }
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  const forcedView = viewParam === '2d' || viewParam === '3d' ? viewParam : null;

  const rawHash = window.location.hash.replace(/^#/, '').trim();
  if (rawHash.startsWith('project=')) {
    const projectId = rawHash.slice('project='.length);
    const matched = PROJECTS.find((p) => p.id === projectId) ?? null;
    return {
      forcedView: forcedView ?? (matched ? '2d' : null),
      section: matched ? 'projects' : null,
      project: matched,
    };
  }

  const normalized = rawHash.toLowerCase() as StationId;
  const section = VALID_SECTIONS.has(normalized) ? normalized : null;
  return { forcedView, section, project: null };
}

function App() {
  const profile = useMemo(() => getDeviceProfile(), []);
  const initialNav = useMemo(() => parseInitialNavigation(), []);

  const startInQuickView =
    !profile.webglSupported ||
    initialNav.forcedView === '2d' ||
    (initialNav.forcedView !== '3d' &&
      (profile.deviceClass === 'mobile' ||
        profile.networkTier === 'slow' ||
        profile.tier === 'low' ||
        Boolean(initialNav.section)));

  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(
    initialNav.project
  );
  // Start loading the 3D bundle immediately in parallel instead of waiting behind an artificial timer
  const [mountWorld, setMountWorld] = useState(
    () => !startInQuickView && profile.webglSupported
  );
  const [loaderPhase, setLoaderPhase] = useState<AKLoaderPhase | 'done'>(() =>
    startInQuickView ? 'done' : 'enter_slam'
  );
  const [showLoaderSkip, setShowLoaderSkip] = useState(false);
  const [inQuickView, setInQuickView] = useState(() => startInQuickView);
  const [quickViewSection, setQuickViewSection] = useState<string | null>(
    initialNav.section
  );
  const [worldStationRequest, setWorldStationRequest] = useState<{
    id: StationId;
    seq: number;
  } | null>(
    initialNav.forcedView === '3d' && initialNav.section
      ? { id: initialNav.section, seq: 1 }
      : null
  );

  const sceneReadyRef = useRef(startInQuickView);
  const loaderStartRef = useRef<number>(performance.now());
  const exitTimerRef = useRef<number | null>(null);
  const pendingExitTimerRef = useRef<number | null>(null);

  const triggerExitSequence = useCallback(() => {
    setShowLoaderSkip(false);
    setLoaderPhase((cur) => {
      if (cur === 'exit_right' || cur === 'done') return cur;
      return 'exit_right';
    });
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      setLoaderPhase('done');
    }, 420);
  }, []);

  useEffect(() => {
    if (startInQuickView) return;

    const tHold = window.setTimeout(() => {
      setLoaderPhase((cur) => {
        if (cur !== 'enter_slam') return cur;
        if (sceneReadyRef.current) {
          triggerExitSequence();
          return 'exit_right';
        }
        return 'holding';
      });
    }, 360);

    const tSkipReveal = window.setTimeout(() => {
      if (!sceneReadyRef.current) {
        setShowLoaderSkip(true);
      }
    }, 900);

    const tFailSafe = window.setTimeout(() => {
      sceneReadyRef.current = true;
      triggerExitSequence();
    }, 4500);

    return () => {
      window.clearTimeout(tHold);
      window.clearTimeout(tSkipReveal);
      window.clearTimeout(tFailSafe);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      if (pendingExitTimerRef.current) window.clearTimeout(pendingExitTimerRef.current);
    };
  }, [triggerExitSequence, startInQuickView]);

  const handleSceneReady = useCallback(() => {
    sceneReadyRef.current = true;
    const elapsed = performance.now() - loaderStartRef.current;
    const minSlamMs = 360;
    const delay = elapsed >= minSlamMs ? 16 : minSlamMs - elapsed;
    if (pendingExitTimerRef.current) window.clearTimeout(pendingExitTimerRef.current);
    pendingExitTimerRef.current = window.setTimeout(() => triggerExitSequence(), delay);
  }, [triggerExitSequence]);

  const handleReplayBoot = useCallback(() => {
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    if (pendingExitTimerRef.current) window.clearTimeout(pendingExitTimerRef.current);
    loaderStartRef.current = performance.now();
    setShowLoaderSkip(false);
    setLoaderPhase('enter_slam');
    pendingExitTimerRef.current = window.setTimeout(() => {
      triggerExitSequence();
    }, 520);
  }, [triggerExitSequence]);

  const handleOpenQuickView = useCallback((sectionId?: string) => {
    setShowLoaderSkip(false);
    setLoaderPhase('done');
    setQuickViewSection(sectionId ?? null);
    setInQuickView(true);
  }, []);

  const handleEnter3DWorld = useCallback(
    (sectionId?: string) => {
      if (!profile.webglSupported) return;
      if (sectionId && VALID_SECTIONS.has(sectionId as StationId)) {
        setWorldStationRequest((prev) => ({
          id: sectionId as StationId,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
      if (!mountWorld) {
        setMountWorld(true);
      }
      setInQuickView(false);
    },
    [mountWorld, profile.webglSupported]
  );

  const handleSelectProject = useCallback((project: ProjectItem | null) => {
    setSelectedProject(project);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      if (project) {
        window.history.replaceState(null, '', `#project=${project.id}`);
      } else if (window.location.hash.startsWith('#project=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, []);

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-[#07090d] text-white relative">
        {mountWorld && profile.webglSupported && (
          <Suspense fallback={null}>
            <MedTechRoverWorld
              isOpen={!inQuickView}
              onSelectProject={handleSelectProject}
              isModalOpen={Boolean(selectedProject)}
              onSceneReady={handleSceneReady}
              onReplayBoot={handleReplayBoot}
              onOpenQuickView={handleOpenQuickView}
              targetStationRequest={worldStationRequest}
            />
          </Suspense>
        )}

        {inQuickView && (
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#fbfaf5] dark:bg-[#181818] text-slate-900 dark:text-white flex items-center justify-center font-mono-code text-xs uppercase tracking-wider">
                Loading Portfolio...
              </div>
            }
          >
            <ClassicPortfolioView
              initialSection={quickViewSection}
              onSelectProject={handleSelectProject}
              onEnter3DWorld={profile.webglSupported ? handleEnter3DWorld : undefined}
              isModalOpen={Boolean(selectedProject)}
            />
          </Suspense>
        )}

        {loaderPhase !== 'done' && (
          <RoboticsF1Loader
            phase={loaderPhase}
            showSkipAction={showLoaderSkip}
            onSkipToQuickView={() => handleOpenQuickView(quickViewSection ?? undefined)}
          />
        )}

        <ProjectModal
          project={selectedProject}
          projects={PROJECTS}
          onSelectProject={handleSelectProject}
          onClose={() => handleSelectProject(null)}
        />
      </div>
    </ThemeProvider>
  );
}

export default App;
