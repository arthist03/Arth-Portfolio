import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Cpu,
  Activity,
  Smartphone,
  ArrowUpRight,
  FileText,
  Copy,
  Check,
  ChevronDown,
  Github,
} from 'lucide-react';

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
  doi     = {10.1007/s42452-026-08571-8},
  url     = {https://link.springer.com/article/10.1007/s42452-026-08571-8}
}`;

const PIPELINE_STEPS = [
  { step: '01', label: '3-Ch EHG Input', detail: '300 Pregnancies' },
  { step: '02', label: 'AR Modeling', detail: 'Uterine Signal Fit' },
  { step: '03', label: 'Model Error', detail: '#1 Predictor' },
  { step: '04', label: '5 Classifiers', detail: 'GB, SVM, KNN, LR, NB' },
];

const METRICS = [
  {
    value: '95.85%',
    label: 'Peak AUC-ROC',
    sub: 'SVM • 92.36% Acc',
    color: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    value: '92.50%',
    label: 'Peak Accuracy',
    sub: 'Gradient Boosting',
    color: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    value: '300',
    label: 'EHG Cohort',
    sub: '3-Channel Signals',
    color: 'text-slate-900 dark:text-white',
  },
  {
    value: '#1',
    label: 'Top Predictor',
    sub: 'AR Model Error',
    color: 'text-amber-700 dark:text-amber-400',
  },
];

const DOMAIN_PILLARS = [
  {
    icon: Cpu,
    title: 'Physical AI & Surgical Robotics',
    focus: 'Embodied Control • Vision • Kinematics',
    summary:
      'Surgical robotics vision & simulation (PyTorch, Unity, Vuforia at SS Innovations), wearable MPU6050 5-motor medical manipulator firmware in C++, and from-scratch MATLAB kinematics.',
    accent: 'bg-amber-100 dark:bg-amber-400/20 text-amber-800 dark:text-amber-300',
    repos: [
      {
        label: 'Medical Manipulator (C++)',
        href: 'https://github.com/arthist03/Gestural-Dual-Mode-Medical-Manipulator',
      },
      {
        label: 'Surgical Kinematics (MATLAB)',
        href: 'https://github.com/arthist03/robotics-from-scratch',
      },
    ],
  },
  {
    icon: Activity,
    title: 'Multimodal & Biosignal AI',
    focus: 'Clinical Waveforms • Interpretable ML',
    summary:
      'Published Springer Nature co-author extracting physiologically informed autoregressive residual features from 3-channel electrohysterogram (EHG) recordings for preterm screening.',
    accent: 'bg-emerald-100 dark:bg-emerald-400/20 text-emerald-800 dark:text-emerald-300',
    repos: [
      {
        label: 'Springer Paper (DOI)',
        href: SPRINGER_URL,
      },
    ],
  },
  {
    icon: Smartphone,
    title: 'Edge AI & Medical Devices',
    focus: 'On-Device Inference • Embedded Hardware',
    summary:
      'Deploying quantized TensorFlow Lite screening pipelines on Android (Kotlin, Firebase) alongside custom Arduino Nano digital auscultation hardware for point-of-care diagnostics.',
    accent: 'bg-sky-100 dark:bg-sky-400/20 text-sky-800 dark:text-sky-300',
    repos: [
      {
        label: 'Eye-Care App (TFLite)',
        href: 'https://github.com/arthist03/Eye-Care-For-You',
      },
      {
        label: 'Digital Stethoscope (C++)',
        href: 'https://github.com/arthist03/Digital_stethoscope',
      },
    ],
  },
];

const ResearchSpotlight: React.FC = () => {
  const [copiedBib, setCopiedBib] = useState(false);
  const [showAbstract, setShowAbstract] = useState(false);

  const handleCopyBibtex = () => {
    navigator.clipboard?.writeText(BIBTEX_CITATION);
    setCopiedBib(true);
    window.setTimeout(() => setCopiedBib(false), 1800);
  };

  return (
    <section
      id="research"
      className="py-20 px-4 bg-[#fbfaf5] dark:bg-[#181818] border-t-[3px] border-slate-900 dark:border-neutral-800"
      aria-labelledby="research-heading"
    >
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <span className="text-xs font-mono-code font-bold uppercase tracking-widest text-slate-600 dark:text-neutral-400">
            [PUBLICATION &amp; ENGINEERING SCOPE]
          </span>
          <h2
            id="research-heading"
            className="text-3xl sm:text-4xl font-display font-bold text-slate-900 dark:text-white uppercase mt-2"
            style={{ textWrap: 'balance' }}
          >
            Peer-Reviewed Research &amp; Core Domains
          </h2>
          <div className="w-16 h-1.5 bg-slate-900 dark:bg-white mx-auto mt-4" />
        </div>

        {/* Extraordinary Springer Nature Publication Showcase */}
        <motion.article
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="neobrutal-card p-5 sm:p-8 bg-white dark:bg-[#1f1f1f] mb-8"
        >
          {/* Top Metadata Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b-2 border-slate-200 dark:border-neutral-700">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-slate-900 dark:border-neutral-400 bg-amber-100 dark:bg-[#272727] text-[10px] font-mono-code font-bold uppercase text-slate-900 dark:text-white">
                <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Springer Nature • Discover Applied Sciences (2026)
              </span>
              <span className="px-2.5 py-1 rounded-md border-2 border-emerald-700 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-[10px] font-mono-code font-bold uppercase text-emerald-800 dark:text-emerald-300">
                Open Access • CC BY 4.0
              </span>
            </div>

            <a
              href={SPRINGER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-mono-code font-bold text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:underline"
            >
              DOI: 10.1007/s42452-026-08571-8
            </a>
          </div>

          {/* Main 2-Column Content (Symmetrical Alignment) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            {/* Left Content (7 cols) */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              <div>
                <h3
                  className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white leading-snug"
                  style={{ textWrap: 'balance' }}
                >
                  <a
                    href={SPRINGER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline decoration-2 underline-offset-4"
                  >
                    Improved classification of term and preterm births from electrohysterogram signals using machine learning with model error features
                  </a>
                </h3>

                <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-neutral-400 mt-2">
                  Omkar S. Powar,{' '}
                  <span className="text-slate-900 dark:text-white underline decoration-amber-400 decoration-2 underline-offset-2">
                    Arth Kadiya
                  </span>
                  , Prakash Pawar, Mithun Kanchan • Vol. 8, Art. 526 (Mar 2026)
                </p>

                <p
                  className="text-sm font-medium text-slate-700 dark:text-neutral-300 leading-relaxed mt-3"
                  style={{ textWrap: 'pretty' }}
                >
                  Introduced an autoregressive <strong className="font-semibold text-slate-900 dark:text-white">model error</strong> residual feature quantifying contraction unpredictability across 300 three-channel EHG pregnancy recordings, boosting accuracy and AUC-ROC across all five benchmarked classifiers.
                </p>
              </div>

              {/* 4-Step Visual Methodology Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PIPELINE_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="p-2.5 rounded-lg border-2 border-slate-900 dark:border-neutral-600 bg-slate-50 dark:bg-[#272727]"
                  >
                    <span className="block text-[10px] font-mono-code font-bold text-indigo-700 dark:text-indigo-400">
                      {item.step}
                    </span>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                      {item.label}
                    </span>
                    <span className="block text-[10px] font-mono-code text-slate-600 dark:text-neutral-400">
                      {item.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Symmetrical 2x2 KPI Grid + Action Buttons (5 cols) */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              <div className="grid grid-cols-2 gap-3 flex-1">
                {METRICS.map((m) => (
                  <div
                    key={m.label}
                    className="p-3.5 rounded-xl border-2 border-slate-900 dark:border-neutral-500 bg-amber-50/70 dark:bg-[#272727] flex flex-col justify-center"
                  >
                    <p className={`text-xl sm:text-2xl font-bold font-mono-code ${m.color}`}>
                      {m.value}
                    </p>
                    <p className="text-[11px] font-mono-code font-bold uppercase text-slate-900 dark:text-white mt-0.5">
                      {m.label}
                    </p>
                    <p className="text-[10px] font-mono-code text-slate-600 dark:text-neutral-400">
                      {m.sub}
                    </p>
                  </div>
                ))}
              </div>

              {/* Action Controls */}
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                <a
                  href={SPRINGER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-2 border-slate-900 dark:border-white bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-mono-code font-bold uppercase whitespace-nowrap shadow-[2px_2px_0px_0px_#eab308] dark:shadow-[2px_2px_0px_0px_#000000] transition-transform active:scale-95"
                >
                  <span>Read Paper</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </a>

                <a
                  href={SPRINGER_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-2 border-slate-900 dark:border-neutral-400 bg-white dark:bg-[#272727] text-slate-900 dark:text-white text-xs font-mono-code font-bold uppercase whitespace-nowrap hover:bg-slate-100 dark:hover:bg-[#313131] transition-transform active:scale-95"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Open PDF</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Utility Bar: Abstract Toggle + Copy BibTeX */}
          <div className="mt-5 pt-4 border-t-2 border-slate-200 dark:border-neutral-700 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              aria-expanded={showAbstract}
              onClick={() => setShowAbstract((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-slate-900 dark:border-neutral-500 bg-slate-50 dark:bg-[#272727] text-xs font-mono-code font-bold uppercase whitespace-nowrap text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#313131] transition-transform active:scale-95"
            >
              <span>{showAbstract ? 'Hide Abstract' : 'Read Abstract & Findings'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-300 ${
                  showAbstract ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleCopyBibtex}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-slate-900 dark:border-neutral-500 bg-white dark:bg-[#272727] text-xs font-mono-code font-bold uppercase whitespace-nowrap text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#313131] transition-transform active:scale-95"
            >
              {copiedBib ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedBib ? 'BibTeX Copied' : 'Copy BibTeX'}</span>
            </button>
          </div>

          {/* Expandable Verified Abstract */}
          {showAbstract && (
            <div
              className="mt-4 p-4 rounded-xl border-2 border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-[#181818] text-sm text-slate-700 dark:text-neutral-300 leading-relaxed space-y-2"
              style={{ textWrap: 'pretty' }}
            >
              <p className="text-[11px] font-mono-code font-bold uppercase text-slate-500 dark:text-neutral-400">
                Published Abstract • Funded by Manipal Academy of Higher Education (MAHE)
              </p>
              <p>
                Preterm birth (PTB) affects an estimated 15 million infants worldwide each year. This work investigates machine learning approaches for distinguishing term and preterm births from three-channel electrohysterogram (EHG) recordings of 300 pregnancies, featuring a novel autoregressive &ldquo;model error&rdquo; feature quantifying uterine contraction unpredictability. Across five classifiers (K-NN, SVM, Logistic Regression, Naive Bayes, and Gradient Boosting), adding the model error feature substantially improved performance in every case—achieving 92.50% accuracy (94.69% AUC-ROC) with Gradient Boosting and 92.36% accuracy (95.85% AUC-ROC) with SVM—while feature importance confirmed model error as the strongest predictor.
              </p>
            </div>
          )}
        </motion.article>

        {/* 3 Hybrid Engineering Pillars + Compact Open-Source Robotics Links */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {DOMAIN_PILLARS.map((pillar, idx) => (
            <motion.div
              key={pillar.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ delay: idx * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="neobrutal-card p-6 bg-white dark:bg-[#1f1f1f] flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className={`p-2.5 rounded-lg border-2 border-slate-900 dark:border-neutral-400 ${pillar.accent}`}>
                    <pillar.icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-mono-code font-bold uppercase text-slate-500 dark:text-neutral-400 text-right">
                    {pillar.focus}
                  </span>
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-2">
                  {pillar.title}
                </h3>
                <p
                  className="text-sm font-medium text-slate-700 dark:text-neutral-300 leading-relaxed"
                  style={{ textWrap: 'pretty' }}
                >
                  {pillar.summary}
                </p>
              </div>

              <div className="pt-3 border-t-2 border-slate-100 dark:border-neutral-800 flex flex-wrap gap-2">
                {pillar.repos.map((repo) => (
                  <a
                    key={repo.label}
                    href={repo.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border-2 border-slate-900 dark:border-neutral-500 bg-slate-50 dark:bg-[#272727] text-[10px] font-mono-code font-bold uppercase text-slate-900 dark:text-white hover:bg-amber-100 dark:hover:bg-[#313131] transition-colors"
                  >
                    <Github className="w-3 h-3 shrink-0" />
                    <span>{repo.label}</span>
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ResearchSpotlight;
