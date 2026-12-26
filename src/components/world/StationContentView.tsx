import React, { useRef, useState } from 'react';
import emailjs from '@emailjs/browser';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  Github,
  Linkedin,
  Loader2,
  MapPin,
  Send,
} from 'lucide-react';
import ArthPP from '/Icon/pp.jpg';
import {
  PROJECT_CATEGORIES,
  ProjectCategory,
  ProjectItem,
  TECH_STACK,
  getFilteredProjects,
} from '../../data/projects';
import { buildSafeMailtoHref, validateContactForm } from '../../utils/contactSecurity';
import { StationId } from './journeySpline';

const SPRINGER_URL = 'https://link.springer.com/article/10.1007/s42452-026-08571-8';
const SPRINGER_PDF_URL = 'https://link.springer.com/content/pdf/10.1007/s42452-026-08571-8.pdf';

const BIBTEX_CITATION = `@article{Powar2026EHG,
  author  = {Powar, Omkar S. and Kadiya, Arth and Pawar, Prakash and Kanchan, Mithun},
  title   = {Improved classification of term and preterm births from electrohysterogram signals using machine learning with model error features},
  journal = {Discover Applied Sciences},
  year    = {2026},
  volume  = {8},
  number  = {5},
  pages   = {526},
  doi     = {10.1007/s42452-026-08571-8}
}`;

const EDUCATION_FULL = [
  {
    degree: 'Masters in Medical Technologies',
    institution: 'IIT Jodhpur & AIIMS Jodhpur, Rajasthan',
    year: '2025 to 2027',
    description:
      'Joint postgraduate program uniting engineering and clinical medicine, focused on medical device development, clinical diagnostics, and applied machine learning.',
    link: 'https://iitj.ac.in/',
  },
  {
    degree: 'B.Tech in Biomedical Engineering',
    institution: 'Manipal Institute of Technology, Karnataka',
    year: '2022 to 2025',
    description:
      'Emphasized medical instrumentation, biosignal acquisition, biomechanics, and clinical systems. Committee contributor with IEEE EMBS Manipal and peer reviewed Springer co-author.',
    link: 'https://www.manipal.edu/mit.html',
  },
  {
    degree: 'Diploma in Biomedical Engineering',
    institution: 'Ganpat University, Mehsana, Gujarat',
    year: '2019 to 2022',
    description:
      'Foundational studies in analog and digital electronics, biomedical equipment maintenance, circuit analysis, and diagnostic hardware testing.',
    link: 'https://www.ganpatuniversity.ac.in/',
  },
];

const EXPERIENCE_FULL = [
  {
    title: 'AI/ML Engineering Intern',
    company: 'Sudhir Srivastava Innovations Pvt. Ltd.',
    period: 'March 2025 - July 2025',
    description:
      'Researched and implemented computer vision and deep learning models for medical robotics tracking and real-time surgical simulation environments.',
    highlights: [
      'Built PyTorch computer vision pipelines for surgical robotics tracking.',
      'Integrated model inference into Unity and Vuforia surgical simulation workflows.',
    ],
    technologies: ['Python', 'PyTorch', 'Unity', 'Vuforia'],
  },
  {
    title: 'Full Stack Web Developer',
    company: 'IEEE Bombay',
    period: 'September 2023 - October 2023',
    description:
      'Collaborated on front-end architecture and module development for Developerstar.com with responsive UI components and functional verification.',
    highlights: [
      'Delivered responsive Svelte and JavaScript components for Developerstar.com.',
      'Verified cross-device layouts and functional flows before production handoff.',
    ],
    technologies: ['Svelte', 'JavaScript', 'HTML5', 'CSS3'],
  },
  {
    title: 'Biomedical Engineering Intern',
    company: 'Wockhardt Hospitals Ltd, Rajkot',
    period: 'June 2023 - July 2023',
    description:
      'Conducted scheduled preventive maintenance, electrical safety inspections, and calibration troubleshooting across critical care clinical systems.',
    highlights: [
      'Executed calibration checks and electrical safety tests on ICU instrumentation.',
      'Supported frontline troubleshooting with hospital biomedical staff.',
    ],
    technologies: ['Device Maintenance', 'Calibration', 'Clinical Support'],
  },
  {
    title: 'Biomedical Engineering Intern',
    company: 'Zydus Hospitals, Ahmedabad',
    period: 'April 2022 - July 2022',
    description:
      'Assisted senior biomedical engineers with device performance verification, regulatory safety protocols, and operational upkeep of diagnostic instrumentation.',
    highlights: [
      'Performed diagnostic instrumentation verification and performance logging.',
      'Maintained regulatory clinical safety compliance records across departments.',
    ],
    technologies: ['Diagnostic Systems', 'Safety Standards', 'Device Testing'],
  },
];


interface StationContentViewProps {
  stationId: StationId;
  isNight: boolean;
  compact?: boolean;
  onSelectProject: (project: ProjectItem) => void;
  onContactVictory?: (senderName: string) => void;
  onContactFailure?: (senderName: string, reason: string) => void;
  onOpenClassicDirect?: (sectionId?: StationId) => void;
}

/**
 * Shared interactive Apple content rendered inside both the Left-Side 3D TV Display
 * and the Fullscreen Reveal Modal so users can scroll, filter, copy, and contact live in 3D.
 */
export const StationContentView: React.FC<StationContentViewProps> = ({
  stationId,
  isNight,
  compact = false,
  onSelectProject,
  onContactVictory,
  onContactFailure,
  onOpenClassicDirect,
}) => {
  const [emailCopied, setEmailCopied] = useState(false);
  const [copiedBib, setCopiedBib] = useState(false);
  const [showAbstract, setShowAbstract] = useState(false);
  const [projectCat, setProjectCat] = useState<ProjectCategory>('ALL');
  const [emailHint, setEmailHint] = useState('');
  const [messageLen, setMessageLen] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const lastSentAtRef = useRef(0);
  const copyEmailTimerRef = useRef<number | null>(null);
  const copyBibTimerRef = useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyEmailTimerRef.current) window.clearTimeout(copyEmailTimerRef.current);
      if (copyBibTimerRef.current) window.clearTimeout(copyBibTimerRef.current);
    };
  }, []);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'error' | null;
    message: string;
    mailtoHref?: string;
  }>({ type: null, message: '' });

  const subCardSurface = isNight
    ? 'bg-white/10 border border-white/15 text-neutral-100'
    : 'bg-slate-100 border border-slate-300/80 text-slate-900';

  const secondaryBtn = isNight
    ? 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
    : 'bg-slate-200/80 hover:bg-slate-300 text-slate-900 border border-slate-300';

  const primaryBtn = isNight
    ? 'bg-white text-slate-950 hover:bg-neutral-200'
    : 'bg-slate-900 text-white hover:bg-black';

  const mutedText = isNight ? 'text-neutral-200' : 'text-slate-700';
  const subtleText = isNight ? 'text-neutral-300' : 'text-slate-600';
  const inputSurface = isNight
    ? 'bg-slate-900/90 border border-white/25 text-white placeholder:text-neutral-400 focus:border-white/60'
    : 'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-900';

  const filteredProjects = getFilteredProjects(projectCat, null);

  const handleCopyEmail = () => {
    navigator.clipboard
      ?.writeText('arthpk09@gmail.com')
      .then(() => {
        setEmailCopied(true);
        if (copyEmailTimerRef.current) window.clearTimeout(copyEmailTimerRef.current);
        copyEmailTimerRef.current = window.setTimeout(() => setEmailCopied(false), 2000);
      })
      .catch(() => undefined);
  };

  const handleCopyBibtex = () => {
    navigator.clipboard
      ?.writeText(BIBTEX_CITATION)
      .then(() => {
        setCopiedBib(true);
        if (copyBibTimerRef.current) window.clearTimeout(copyBibTimerRef.current);
        copyBibTimerRef.current = window.setTimeout(() => setCopiedBib(false), 1800);
      })
      .catch(() => undefined);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRef.current || isSubmitting) return;
    const validation = validateContactForm(new FormData(formRef.current), lastSentAtRef.current);
    if (!validation.ok) {
      if (!validation.silent) {
        setSubmitStatus({ type: 'error', message: validation.error });
      }
      return;
    }

    const { senderName, senderEmail, messageBody } = validation;
    const mailtoHref = buildSafeMailtoHref(
      'arthpk09@gmail.com',
      senderName,
      senderEmail,
      messageBody
    );

    setIsSubmitting(true);
    setSubmitStatus({ type: null, message: '' });
    try {
      await emailjs.sendForm('service_zcrxkhe', 'template_ugetazi', formRef.current, {
        publicKey: 'DM2QBzgf-kjLqNupS',
      });
      lastSentAtRef.current = Date.now();
      setSubmitStatus({
        type: 'success',
        message: 'Message delivered. P1 finish!',
      });
      setMessageLen(0);
      setEmailHint('');
      formRef.current.reset();
      onContactVictory?.(senderName || 'Driver');
    } catch (err: unknown) {
      const detail =
        typeof err === 'object' && err !== null && 'text' in err
          ? String((err as { text?: string }).text ?? '')
          : '';
      const isGrantError = detail.toLowerCase().includes('invalid grant');
      const reason = isGrantError
        ? 'EmailJS Gmail relay token expired.'
        : 'Message transmission relay failed.';
      setSubmitStatus({
        type: 'error',
        message: `${reason} Launching incident lap...`,
        mailtoHref,
      });
      onContactFailure?.(senderName || 'Driver', reason);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (stationId === 'about') {
    return (
      <div className={compact ? 'space-y-3' : 'space-y-6'}>
        <div
          className={`flex ${compact ? 'items-center gap-3 p-3' : 'flex-col sm:flex-row sm:items-center gap-5 p-5'} rounded-2xl ${subCardSurface}`}
        >
          <img
            src={ArthPP}
            alt="Arth Kadiya"
            className={`${compact ? 'w-14 h-14' : 'w-24 h-24'} rounded-2xl object-cover shrink-0 border border-white/15`}
          />
          <div className="space-y-1 min-w-0">
            <h3 className={compact ? 'text-[14px] font-semibold' : 'text-xl font-semibold'}>
              Arth Kadiya
            </h3>
            <p className="text-[12px] font-semibold text-amber-500">AI/ML &amp; Biomedical Engineer</p>
            <p className={`text-[11px] flex items-center gap-1 ${mutedText}`}>
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              IIT Jodhpur &amp; AIIMS Jodhpur, India
            </p>
            {!compact && (
              <p className={`text-[14px] leading-relaxed pt-1 ${mutedText}`}>
                Working at the intersection of machine learning and biomedical engineering to build
                diagnostic algorithms, computer vision tools, and medical device hardware for
                clinical applications.
              </p>
            )}
          </div>
        </div>

        {compact && (
          <p className={`text-[12px] leading-relaxed ${mutedText}`}>
            Working at the intersection of machine learning and biomedical engineering to build
            diagnostic algorithms, surgical robotics perception, and clinical hardware.
          </p>
        )}

        <div className={`grid ${compact ? 'grid-cols-2 gap-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'}`}>
          {[
            ['IITJ & AIIMS', 'Masters in MedTech'],
            ['SS Innovations', 'Surgical Robotics Intern'],
            ['Springer 2026', 'Peer Reviewed Co Author'],
            ['24+ Repositories', 'ML, Vision & Firmware'],
          ].map(([head, sub]) => (
            <div key={head} className={`${compact ? 'p-2.5' : 'p-4'} rounded-xl ${subCardSurface}`}>
              <p className={`${compact ? 'text-[12px]' : 'text-[15px]'} font-semibold`}>{head}</p>
              <p className={`text-[10px] mt-0.5 ${subtleText}`}>{sub}</p>
            </div>
          ))}
        </div>

        <div>
          <p className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${subtleText}`}>
            Core Technologies
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TECH_STACK.map((tech) => (
              <span
                key={tech}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-medium ${subCardSurface}`}
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
          <a
            href="/resume.html"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-amber-300 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-transform duration-300 active:scale-[0.98]"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>View Resume</span>
          </a>
          {onOpenClassicDirect && (
            <button
              type="button"
              onClick={() => onOpenClassicDirect('about')}
              className={`w-full py-2.5 px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-transform duration-300 active:scale-[0.98] ${primaryBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Quick View (2D)</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (stationId === 'research') {
    return (
      <div className={compact ? 'space-y-3' : 'space-y-6'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
              isNight ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-900'
            }`}
          >
            Springer Nature · Discover Applied Sciences (2026) · CC BY 4.0
          </span>
          <span className={`text-[10px] ${subtleText}`}>DOI 10.1007/s42452 026 08571 8</span>
        </div>

        <h3 className={`${compact ? 'text-[13px]' : 'text-lg sm:text-xl'} font-semibold leading-snug`}>
          Improved classification of term and preterm births from electrohysterogram signals using
          machine learning with model error features
        </h3>

        <p className={`text-[11px] ${mutedText}`}>
          Omkar S. Powar, <strong className={isNight ? 'text-white' : 'text-slate-900'}>Arth Kadiya</strong>,
          Prakash Pawar, Mithun Kanchan · Vol. 8, Issue 5, Art. 526
        </p>

        <div className={`grid ${compact ? 'grid-cols-2 gap-2' : 'grid-cols-2 sm:grid-cols-4 gap-3'}`}>
          <div className={`${compact ? 'p-2.5' : 'p-4'} rounded-xl ${subCardSurface}`}>
            <span className="block text-base font-semibold text-emerald-500">95.85%</span>
            <span className={`block text-[10px] ${subtleText}`}>Peak AUC ROC (SVM)</span>
          </div>
          <div className={`${compact ? 'p-2.5' : 'p-4'} rounded-xl ${subCardSurface}`}>
            <span className="block text-base font-semibold text-emerald-500">92.50%</span>
            <span className={`block text-[10px] ${subtleText}`}>Peak Accuracy (GB)</span>
          </div>
          <div className={`${compact ? 'p-2.5' : 'p-4'} rounded-xl ${subCardSurface}`}>
            <span className="block text-base font-semibold">300</span>
            <span className={`block text-[10px] ${subtleText}`}>3 Ch EHG Pregnancies</span>
          </div>
          <div className={`${compact ? 'p-2.5' : 'p-4'} rounded-xl ${subCardSurface}`}>
            <span className="block text-base font-semibold text-amber-500">#1</span>
            <span className={`block text-[10px] ${subtleText}`}>AR Model Error Feature</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href={SPRINGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
          >
            Read Paper <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
          <a
            href={SPRINGER_PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${secondaryBtn}`}
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </a>
          <button
            type="button"
            onClick={handleCopyBibtex}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${secondaryBtn}`}
          >
            {copiedBib ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedBib ? 'Copied' : 'BibTeX'}
          </button>
          <button
            type="button"
            onClick={() => setShowAbstract((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${secondaryBtn}`}
          >
            Abstract
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAbstract ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showAbstract && (
          <div className={`p-3 rounded-xl text-[11px] leading-relaxed ${subCardSurface}`}>
            Evaluated three channel electrohysterogram (EHG) signals across 300 pregnancies using an
            autoregressive model error residual feature measuring uterine contraction
            unpredictability, improving performance across all five benchmarked classifiers.
          </div>
        )}
      </div>
    );
  }

  if (stationId === 'education') {
    return (
      <div className={`grid ${compact ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 md:grid-cols-3 gap-4'}`}>
        {EDUCATION_FULL.map((edu) => (
          <div key={edu.degree} className={`${compact ? 'p-3' : 'p-5'} rounded-xl space-y-1.5 ${subCardSurface}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-500 text-[10px] font-semibold">
                {edu.year}
              </span>
              <a
                href={edu.link}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visit ${edu.institution}`}
                className={`p-1 rounded-lg ${secondaryBtn}`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <h3 className={`${compact ? 'text-[13px]' : 'text-[16px]'} font-semibold leading-snug`}>
              {edu.degree}
            </h3>
            <p className={`text-[11px] font-medium ${mutedText}`}>{edu.institution}</p>
            <p className={`text-[11px] leading-relaxed ${subtleText}`}>{edu.description}</p>
          </div>
        ))}
      </div>
    );
  }

  if (stationId === 'experience') {
    return (
      <div className={`grid ${compact ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 md:grid-cols-2 gap-4'}`}>
        {EXPERIENCE_FULL.map((exp, i) => (
          <div key={exp.company} className={`${compact ? 'p-3' : 'p-5'} rounded-xl space-y-1.5 ${subCardSurface}`}>
            <span className="text-[10px] font-semibold text-sky-500">
              0{i + 1} · {exp.period}
            </span>
            <div>
              <h3 className={`${compact ? 'text-[13px]' : 'text-[16px]'} font-semibold`}>{exp.title}</h3>
              <p className={`text-[11px] font-medium ${mutedText}`}>{exp.company}</p>
            </div>
            <p className={`text-[11px] leading-relaxed ${subtleText}`}>{exp.description}</p>
            <ul className={`list-disc pl-4 space-y-1 text-[11px] leading-relaxed ${mutedText}`}>
              {exp.highlights.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {exp.technologies.map((tech) => (
                <span
                  key={tech}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                    isNight ? 'bg-white/10 text-neutral-200' : 'bg-slate-900/[0.06] text-slate-900'
                  }`}
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (stationId === 'projects') {
    return (
      <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
        <div className="flex flex-wrap gap-1.5">
          {PROJECT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setProjectCat(cat)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                projectCat === cat ? primaryBtn : secondaryBtn
              }`}
            >
              {cat === 'ALL' ? 'All Projects' : cat}
            </button>
          ))}
        </div>

        <div className={`grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 md:grid-cols-2 gap-4'}`}>
          {filteredProjects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project)}
              className={`text-left ${compact ? 'p-3' : 'p-5'} rounded-xl transition-all flex items-start justify-between gap-2 active:scale-[0.99] ${subCardSurface}`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className={`${compact ? 'text-[12px]' : 'text-[15px]'} font-semibold leading-snug`}>
                    {project.title}
                  </span>
                </div>
                {project.badge && (
                  <span className="inline-block px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-[10px] font-medium">
                    {project.badge}
                  </span>
                )}
                <p className={`text-[11px] leading-relaxed ${subtleText}`}>{project.description}</p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {project.tags.map((t) => (
                    <span
                      key={t}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                        isNight ? 'bg-white/10 text-neutral-300' : 'bg-slate-900/[0.06] text-slate-900'
                      }`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 shrink-0 mt-0.5" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (stationId === 'contact') {
    return (
      <div className={`grid ${compact ? 'grid-cols-1 gap-3' : 'grid-cols-1 md:grid-cols-5 gap-6'}`}>
      <div className={compact ? 'space-y-2' : 'md:col-span-2 space-y-4'}>
        <p className={`text-[12px] leading-relaxed ${mutedText}`}>
          Open to clinical ML engineering roles, medical technology research collaborations, and
          surgical robotics opportunities.
        </p>

        <button
          type="button"
          onClick={handleCopyEmail}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-[12px] font-medium ${subCardSurface}`}
        >
          <span>arthpk09@gmail.com</span>
          <span className="inline-flex items-center gap-1 text-sky-500 text-[11px] font-semibold">
            {emailCopied ? (
              <>
                <Check className="w-3.5 h-3.5" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copy
              </>
            )}
          </span>
        </button>

        <div className="flex flex-wrap gap-1.5">
          <a
            href="/resume.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> Resume
          </a>
          <a
            href="https://github.com/arthist03"
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${secondaryBtn}`}
          >
            <Github className="w-3.5 h-3.5" /> GitHub
          </a>
          <a
            href="https://linkedin.com/in/arthkadiya"
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${secondaryBtn}`}
          >
            <Linkedin className="w-3.5 h-3.5" /> LinkedIn
          </a>
        </div>
      </div>

      <form
        ref={formRef}
        onSubmit={handleContactSubmit}
        className={`${compact ? 'p-3' : 'md:col-span-3 p-5'} rounded-xl space-y-2.5 ${subCardSurface}`}
      >
        <input type="hidden" name="to_name" value="Arth Kadiya" />
        <input
          type="text"
          name="website_url"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            name="user_name"
            placeholder="Your Name"
            maxLength={120}
            required
            className={`w-full px-3 py-2 rounded-lg text-[12px] outline-none select-text ${inputSurface}`}
          />
          <input
            type="email"
            name="user_email"
            placeholder="Email address"
            maxLength={254}
            onBlur={(e) => {
              const val = e.currentTarget.value.trim();
              setEmailHint(
                val && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)
                  ? 'Enter a valid email (e.g. name@domain.com)'
                  : ''
              );
            }}
            onChange={() => {
              if (emailHint) setEmailHint('');
            }}
            required
            className={`w-full px-3 py-2 rounded-lg text-[12px] outline-none select-text ${inputSurface}`}
          />
        </div>
        {emailHint && (
          <p className="text-[11px] font-medium text-red-400">{emailHint}</p>
        )}
        <textarea
          name="message"
          rows={compact ? 2 : 4}
          placeholder="Write your message..."
          maxLength={2000}
          onChange={(e) => setMessageLen(e.currentTarget.value.length)}
          required
          className={`w-full px-3 py-2 rounded-lg text-[12px] outline-none resize-none select-text ${inputSurface}`}
        />
        <div className={`text-right text-[10px] font-mono-code tabular-nums ${subtleText}`}>
          {messageLen} / 2000
        </div>

        {submitStatus.type && (
          <div
            role="status"
            aria-live="polite"
            className={`text-[11px] font-medium px-3 py-2 rounded-lg space-y-1.5 ${
              submitStatus.type === 'success'
                ? 'bg-emerald-500/20 text-emerald-500'
                : 'bg-red-500/15 text-red-400'
            }`}
          >
            <p>{submitStatus.message}</p>
            {submitStatus.mailtoHref && (
              <a
                href={submitStatus.mailtoHref}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white text-slate-900 text-[11px] font-semibold hover:bg-neutral-200"
              >
                <Send className="w-3 h-3" />
                Send via Email App
              </a>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className={`w-full py-2.5 rounded-xl text-[12px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed ${primaryBtn}`}
        >
          {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>Send Message</span>
        </button>
      </form>
    </div>
    );
  }

  return null;
};
