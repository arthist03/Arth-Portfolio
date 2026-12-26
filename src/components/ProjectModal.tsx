import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ExternalLink,
  CheckCircle2,
  Layers,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Share2,
  Check,
} from 'lucide-react';
import { ProjectItem } from '../data/projects';

interface ProjectModalProps {
  project: ProjectItem | null;
  projects?: ProjectItem[];
  onSelectProject?: (project: ProjectItem) => void;
  onClose: () => void;
}

const ProjectModal: React.FC<ProjectModalProps> = ({
  project,
  projects = [],
  onSelectProject,
  onClose,
}) => {
  const modalCardRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const currentIdx = project ? projects.findIndex((p) => p.id === project.id) : -1;
  const canNavigate = currentIdx >= 0 && projects.length > 1 && Boolean(onSelectProject);

  const stepProject = (delta: number) => {
    if (!canNavigate || !onSelectProject) return;
    const nextIdx = (currentIdx + delta + projects.length) % projects.length;
    onSelectProject(projects[nextIdx]);
  };

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!project) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setLinkCopied(false);

    const frame = window.requestAnimationFrame(() => {
      const card = modalCardRef.current;
      if (!card) return;
      const focusable = card.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) focusable[0].focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowLeft' && canNavigate && onSelectProject) {
        e.preventDefault();
        const prevIdx = (currentIdx - 1 + projects.length) % projects.length;
        onSelectProject(projects[prevIdx]);
        return;
      }
      if (e.key === 'ArrowRight' && canNavigate && onSelectProject) {
        e.preventDefault();
        const nextIdx = (currentIdx + 1) % projects.length;
        onSelectProject(projects[nextIdx]);
        return;
      }
      if (e.key === 'Tab' && modalCardRef.current) {
        const focusable = Array.from(
          modalCardRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [project, projects, currentIdx, canNavigate, onSelectProject, onClose]);

  const handleCopyShareLink = () => {
    if (!project || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#project=${project.id}`;
    navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => {
        setLinkCopied(true);
        if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = window.setTimeout(() => setLinkCopied(false), 1800);
      })
      .catch(() => undefined);
  };

  return (
    <AnimatePresence>
      {project && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
        >
          <motion.div
            ref={modalCardRef}
            initial={{ opacity: 0.92, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="neobrutal-card w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-[#1f1f1f] p-4 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="flex flex-wrap gap-2 mb-2">
                  {project.categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-2.5 py-0.5 text-[10px] font-mono-code font-bold uppercase rounded-md border-2 border-slate-900 dark:border-neutral-400 bg-amber-100 dark:bg-neutral-800 text-slate-900 dark:text-white"
                    >
                      {cat}
                    </span>
                  ))}
                  {project.badge && (
                    <span className="px-2.5 py-0.5 text-[10px] font-mono-code font-bold uppercase rounded-md border-2 border-emerald-700 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                      {project.badge}
                    </span>
                  )}
                </div>
                <h3
                  id="project-modal-title"
                  className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  {project.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close project case study"
                className="p-2 rounded-lg border-2 border-slate-900 dark:border-neutral-400 bg-white dark:bg-[#272727] text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#313131] transition-transform active:scale-95 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="h-44 sm:h-48 w-full rounded-xl overflow-hidden border-2 border-slate-900 dark:border-neutral-500 mb-5 bg-slate-100 dark:bg-[#181818]">
              <img
                src={project.image}
                alt={project.title}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>

            <div className="space-y-5 text-sm text-slate-700 dark:text-neutral-300 leading-relaxed" style={{ textWrap: 'pretty' }}>
              {/* System Pipeline Dataflow Strip */}
              <div>
                <h4 className="text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-2">
                  System Pipeline
                </h4>
                <div className="flex flex-wrap items-center gap-1.5">
                  {project.pipeline.map((node, idx) => (
                    <React.Fragment key={node}>
                      <span className="px-2.5 py-1 rounded-md border-2 border-slate-900 dark:border-neutral-500 bg-slate-50 dark:bg-[#272727] text-[11px] font-mono-code font-bold text-slate-900 dark:text-white">
                        {node}
                      </span>
                      {idx < project.pipeline.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-1.5">
                  Clinical &amp; Engineering Context
                </h4>
                <p className="font-medium text-slate-800 dark:text-neutral-200">
                  {project.clinicalProblem}
                </p>
              </div>

              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-2">
                  <Layers className="w-3.5 h-3.5" />
                  Pipeline Implementation
                </h4>
                <ul className="space-y-2">
                  {project.architecture.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="font-mono-code text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#272727] border border-slate-300 dark:border-neutral-600 text-slate-800 dark:text-neutral-200 shrink-0">
                        0{i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl border-2 border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-[#181818]">
                <h4 className="flex items-center gap-1.5 text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-400 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Engineering Constraint
                </h4>
                <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-neutral-300">
                  {project.constraints}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-2">
                  Key Outcomes
                </h4>
                <ul className="space-y-1.5">
                  {project.outcomes.map((out, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{out}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {project.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 text-[11px] font-mono-code font-semibold uppercase rounded-md border-2 border-slate-900 dark:border-neutral-500 bg-slate-50 dark:bg-[#272727] text-slate-900 dark:text-white"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t-2 border-slate-200 dark:border-neutral-700 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                {canNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepProject(-1)}
                      aria-label="Previous project case study"
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-mono-code font-bold uppercase whitespace-nowrap rounded-lg border-2 border-slate-900 dark:border-neutral-400 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stepProject(1)}
                      aria-label="Next project case study"
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-mono-code font-bold uppercase whitespace-nowrap rounded-lg border-2 border-slate-900 dark:border-neutral-400 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  aria-label="Copy direct link to project"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono-code font-bold uppercase whitespace-nowrap rounded-lg border-2 border-slate-900 dark:border-neutral-400 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied Link</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Share</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {project.link && (
                  <a
                    href={project.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono-code font-bold uppercase whitespace-nowrap rounded-lg border-2 border-slate-900 dark:border-white bg-amber-200 dark:bg-amber-400 text-slate-900 shadow-[2px_2px_0px_0px_#0f172a] hover:bg-amber-300 transition-transform active:scale-95"
                  >
                    {project.linkLabel || 'View Repository'}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-mono-code font-bold uppercase whitespace-nowrap rounded-lg border-2 border-slate-900 dark:border-neutral-400 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#272727] transition-transform active:scale-95"
                >
                  Close
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ProjectModal;
