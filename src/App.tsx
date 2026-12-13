import { Suspense, useState, useEffect, useCallback, useRef, useMemo, lazy } from 'react';
import ProjectModal from './components/ProjectModal';
import { ThemeProvider } from './components/ThemeContext';
import { RoboticsF1Loader, AKLoaderPhase } from './components/world/RoboticsF1Loader';
import { ProjectItem } from './data/projects';
import { getDeviceProfile } from './utils/deviceTier';

const MedTechRoverWorld = lazy(() => import('./components/MedTechRoverWorld'));
const ClassicPortfolioView = lazy(() => import('./components/ClassicPortfolioView'));

function App() {
  const profile = useMemo(() => getDeviceProfile(), []);
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [mountWorld, setMountWorld] = useState(false);
  const [loaderPhase, setLoaderPhase] = useState<AKLoaderPhase | 'done'>('enter_slam');
  const [inClassicPitStop, setInClassicPitStop] = useState(() => !profile.webglSupported);
  const [pitExitSignal, setPitExitSignal] = useState(0);

  const sceneReadyRef = useRef(!profile.webglSupported);
  const loaderStartRef = useRef<number>(performance.now());
  const exitTimerRef = useRef<number | null>(null);

  const triggerExitSequence = useCallback(() => {
    setLoaderPhase((cur) => {
      if (cur === 'exit_right' || cur === 'done') return cur;
      return 'exit_right';
    });
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      setLoaderPhase('done');
    }, 720);
  }, []);

  useEffect(() => {
    const tMount = window.setTimeout(() => {
      if (profile.webglSupported) {
        setMountWorld(true);
      }
      setLoaderPhase((cur) => {
        if (cur !== 'enter_slam') return cur;
        if (sceneReadyRef.current) {
          triggerExitSequence();
          return 'exit_right';
        }
        return 'holding';
      });
    }, 260);

    const tFailSafe = window.setTimeout(() => {
      sceneReadyRef.current = true;
      triggerExitSequence();
    }, 9000);

    return () => {
      window.clearTimeout(tMount);
      window.clearTimeout(tFailSafe);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, [triggerExitSequence, profile.webglSupported]);

  const handleSceneReady = useCallback(() => {
    sceneReadyRef.current = true;
    const elapsed = performance.now() - loaderStartRef.current;
    const minSlamMs = 680;
    const delay = elapsed >= minSlamMs ? 40 : minSlamMs - elapsed;
    window.setTimeout(() => triggerExitSequence(), delay);
  }, [triggerExitSequence]);

  const handleReplayBoot = useCallback(() => {
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    loaderStartRef.current = performance.now();
    setLoaderPhase('enter_slam');
    window.setTimeout(() => {
      triggerExitSequence();
    }, 900);
  }, [triggerExitSequence]);

  const handleEnterPitStop = useCallback(() => {
    setInClassicPitStop(true);
  }, []);

  const handleExitPitStop = useCallback(() => {
    setInClassicPitStop(false);
    setPitExitSignal((c) => c + 1);
  }, []);

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-[#07090d] text-white relative">
        {mountWorld && profile.webglSupported && (
          <Suspense fallback={null}>
            <MedTechRoverWorld
              isOpen={!inClassicPitStop}
              onSelectProject={setSelectedProject}
              isModalOpen={Boolean(selectedProject)}
              onSceneReady={handleSceneReady}
              onReplayBoot={handleReplayBoot}
              onEnterPitStop={handleEnterPitStop}
              pitExitSignal={pitExitSignal}
            />
          </Suspense>
        )}

        {inClassicPitStop && (
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#fbfaf5] dark:bg-[#181818] text-slate-900 dark:text-white flex items-center justify-center font-mono-code text-xs uppercase tracking-wider">
                Entering Classic Website Pit Box...
              </div>
            }
          >
            <ClassicPortfolioView
              onSelectProject={setSelectedProject}
              onExitPitStop={handleExitPitStop}
              isModalOpen={Boolean(selectedProject)}
            />
          </Suspense>
        )}

        {loaderPhase !== 'done' && <RoboticsF1Loader phase={loaderPhase} />}

        <ProjectModal
          project={selectedProject}
          onClose={() => setSelectedProject(null)}
        />
      </div>
    </ThemeProvider>
  );
}

export default App;
