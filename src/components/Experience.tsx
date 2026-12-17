import { motion } from 'framer-motion';
import { Briefcase, Calendar } from 'lucide-react';

interface ExperienceItem {
  title: string;
  company: string;
  period: string;
  description: string;
  highlights: string[];
  technologies: string[];
  image: string;
}

const Experience = () => {
  const experiences: ExperienceItem[] = [
    {
      title: 'AI/ML Engineering Intern',
      company: 'Sudhir Srivastava Innovations Pvt. Ltd.',
      period: 'March 2025 - July 2025',
      description: 'Researched and implemented computer vision and deep learning models for medical robotics tracking and simulation environments.',
      highlights: [
        'Developed and evaluated PyTorch computer vision tracking models tailored for surgical instrument perception.',
        'Integrated perception inference pipelines into real-time Unity and Vuforia surgical robotics simulation scenes.',
      ],
      technologies: ['Python', 'PyTorch', 'Unity', 'Vuforia'],
      image: 'https://picknik.ai/assets/images/our-clients/SSInnovations.png',
    },
    {
      title: 'Full Stack Web Developer',
      company: 'IEEE Bombay',
      period: 'September 2023 - October 2023',
      description: 'Collaborated on the front-end architecture and module development for Developerstar.com, implementing responsive components and functional testing.',
      highlights: [
        'Built reusable responsive UI modules in Svelte, JavaScript, HTML5, and CSS3 for Developerstar.com.',
        'Executed cross-device functional QA and responsive layout verification ahead of production release.',
      ],
      technologies: ['Svelte', 'JavaScript', 'HTML5', 'CSS3'],
      image: 'https://ieeebombay.org/wp-content/uploads/2023/02/IEEE_BS_New_Logo_with_Killa-removebg-preview.png',
    },
    {
      title: 'Biomedical Engineering Intern',
      company: 'Wockhardt Hospitals Ltd, Rajkot',
      period: 'June 2023 - July 2023',
      description: 'Conducted scheduled preventive maintenance, safety inspections, and functional troubleshooting on clinical equipment across critical care units.',
      highlights: [
        'Completed scheduled calibration checks and electrical safety inspections for critical care and ICU instrumentation.',
        'Supported frontline fault isolation and corrective troubleshooting to sustain hospital uptime.',
      ],
      technologies: ['Device Maintenance', 'Calibration', 'Troubleshooting', 'Clinical Support'],
      image: 'https://th.bing.com/th/id/OIP.cjdU01fCkHQEumd_XcAyzAHaCn?w=350&h=123&c=7&r=0&o=5&dpr=1.3&pid=1.7',
    },
    {
      title: 'Biomedical Engineering Intern',
      company: 'Zydus Hospitals, Ahmedabad',
      period: 'April 2022 - July 2022',
      description: 'Assisted senior biomedical engineers with device performance verification, regulatory safety protocols, and operational upkeep of diagnostic instrumentation.',
      highlights: [
        'Executed diagnostic system performance verification and preventive inspection logs under senior engineers.',
        'Maintained regulatory clinical safety documentation across hospital diagnostic departments.',
      ],
      technologies: ['Diagnostic Systems', 'Safety Standards', 'Device Testing', 'Documentation'],
      image: 'https://zydushospitals.com/images/gallery/ahmedabad-gallery-19.jpg',
    },
  ];

  return (
    <section
      className="py-20 sm:py-24 bg-[#fbfaf5] dark:bg-[#181818] border-t-[3px] border-slate-900 dark:border-neutral-800 transition-colors duration-300"
      id="experience"
    >
      <div className="max-w-6xl mx-auto px-4">
        
        <div className="text-center mb-14 sm:mb-16">
          <span className="text-xs font-mono-code font-bold uppercase tracking-widest text-slate-600 dark:text-neutral-400">
            [WORK]
          </span>
          <h2
            className="text-3xl sm:text-4xl font-display font-bold text-slate-900 dark:text-white uppercase mt-2"
            style={{ textWrap: 'balance' }}
          >
            Professional Experience
          </h2>
          <div className="w-16 h-1.5 bg-slate-900 dark:bg-white mx-auto mt-4" />
        </div>

        {/* Timeline Container */}
        <div className="relative border-l-[3px] border-slate-900 dark:border-neutral-400 ml-4 sm:ml-6 pl-6 sm:pl-10 space-y-8 sm:space-y-10">
          
          {experiences.map((exp, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0.92, x: -10 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.05 }}
              transition={{ delay: index * 0.03, duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative group"
            >
              {/* Timeline dot/badge node centered cleanly on axis */}
              <div 
                className="absolute -left-[39px] sm:-left-[57px] top-5 sm:top-6 w-7 h-7 sm:w-8 sm:h-8 rounded-lg border-2 border-slate-900 dark:border-neutral-300 bg-amber-200 dark:bg-amber-400 text-slate-900 flex items-center justify-center font-mono-code font-bold text-xs sm:text-sm shadow-[1.5px_1.5px_0px_0px_#0f172a] shrink-0"
              >
                0{index + 1}
              </div>

              {/* Stark card container */}
              <div
                className="neobrutal-card p-5 sm:p-8 bg-white dark:bg-[#1f1f1f]"
              >
                <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6">
                  {/* Briefcase Icon Container */}
                  <div
                    className="p-3.5 rounded-lg border-2 border-slate-900 dark:border-neutral-300 bg-indigo-100 dark:bg-indigo-400 text-slate-900 shrink-0"
                  >
                    <Briefcase className="w-6 h-6" />
                  </div>

                  <div className="flex-1 w-full">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div>
                        <h3
                          className="text-xl font-display font-bold text-slate-900 dark:text-white uppercase leading-snug"
                          style={{ textWrap: 'balance' }}
                        >
                          {exp.title}
                        </h3>
                        <p className="text-indigo-700 dark:text-indigo-400 font-bold text-sm mt-0.5">
                          {exp.company}
                        </p>
                      </div>
                      
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-slate-900 dark:border-neutral-400 bg-slate-50 dark:bg-[#272727] text-xs font-mono-code font-bold uppercase whitespace-nowrap text-slate-900 dark:text-white shadow-[1.5px_1.5px_0px_0px_#0f172a] shrink-0">
                        <Calendar className="w-3.5 h-3.5 mr-0.5 shrink-0" />
                        <span>{exp.period}</span>
                      </div>
                    </div>

                    <p
                      className="text-slate-700 dark:text-neutral-300 text-sm font-medium leading-relaxed mb-3 max-w-[68ch]"
                      style={{ textWrap: 'pretty' }}
                    >
                      {exp.description}
                    </p>

                    <ul className="list-disc pl-5 space-y-1.5 mb-5 max-w-[68ch] text-xs sm:text-sm text-slate-700 dark:text-neutral-300">
                      {exp.highlights.map((bullet) => (
                        <li key={bullet} style={{ textWrap: 'pretty' }}>
                          {bullet}
                        </li>
                      ))}
                    </ul>

                    {/* Tech Pills */}
                    <div className="flex flex-wrap gap-2.5">
                      {exp.technologies.map((tech) => (
                        <span
                          key={tech}
                          className="px-3 py-1 rounded-md text-[10px] font-mono-code font-bold border-2 border-slate-900 dark:border-neutral-500 bg-white dark:bg-[#272727] text-slate-900 dark:text-white shadow-[1.5px_1.5px_0px_0px_#0f172a]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Experience;