import React, { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Send, Github, Linkedin, Mail, Loader2, Copy, Check, FileText } from "lucide-react";
import emailjs from "@emailjs/browser";
import { buildSafeMailtoHref, validateContactForm } from "../utils/contactSecurity";

const Contact = () => {
  const formRef = useRef<HTMLFormElement>(null);
  const lastSentAtRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailHint, setEmailHint] = useState("");
  const [messageLen, setMessageLen] = useState(0);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyEmail = () => {
    navigator.clipboard
      ?.writeText("arthpk09@gmail.com")
      .then(() => {
        setEmailCopied(true);
        if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setEmailCopied(false), 2000);
      })
      .catch(() => undefined);
  };
  const [submitStatus, setSubmitStatus] = useState<{
    type: "success" | "error" | null;
    message: string;
    mailtoHref?: string;
  }>({ type: null, message: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRef.current || isSubmitting) return;

    const validation = validateContactForm(new FormData(formRef.current), lastSentAtRef.current);
    if (!validation.ok) {
      if (!validation.silent) {
        setSubmitStatus({ type: "error", message: validation.error });
      }
      return;
    }

    const mailtoHref = buildSafeMailtoHref(
      "arthpk09@gmail.com",
      validation.senderName,
      validation.senderEmail,
      validation.messageBody
    );

    setIsSubmitting(true);
    setSubmitStatus({ type: null, message: "" });

    try {
      await emailjs.sendForm(
        "service_zcrxkhe",
        "template_ugetazi",
        formRef.current,
        "DM2QBzgf-kjLqNupS"
      );

      lastSentAtRef.current = Date.now();
      setSubmitStatus({
        type: "success",
        message: "Message sent successfully! I'll get back to you soon.",
      });
      setMessageLen(0);
      setEmailHint("");
      formRef.current.reset();
    } catch {
      setSubmitStatus({
        type: "error",
        message: "Relay failed. You can also send directly via your email app.",
        mailtoHref,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      className="py-20 sm:py-24 bg-[#fbfaf5] dark:bg-[#181818] border-t-[3px] border-slate-900 dark:border-neutral-800 transition-colors duration-300"
      id="contact"
    >
      <div className="max-w-6xl mx-auto px-4">
        
        <div className="text-center mb-14 sm:mb-16">
          <span className="text-xs font-mono-code font-bold uppercase tracking-widest text-slate-600 dark:text-neutral-400">
            [CONTACT]
          </span>
          <h2
            className="text-3xl sm:text-4xl font-display font-bold text-slate-900 dark:text-white uppercase mt-2"
            style={{ textWrap: 'balance' }}
          >
            Let's Connect
          </h2>
          <div className="w-16 h-1.5 bg-slate-900 dark:bg-white mx-auto mt-4" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-12 items-start">
          {/* Information Side (Span 2) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-2 space-y-6"
          >
            <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white uppercase">
              Get in Touch
            </h3>
            <p className="text-slate-700 dark:text-neutral-300 text-sm font-medium leading-relaxed">
              Open to AI/ML Engineer, Biomedical Engineer, and Surgical Robotics R&amp;D roles or research collaborations. Reach out directly in one click or send a message below.
            </p>
            
            <div className="pt-2 space-y-3">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-[3px] border-slate-900 dark:border-neutral-300 bg-white dark:bg-[#272727] text-slate-900 dark:text-white font-mono-code text-xs sm:text-sm font-bold shadow-[3px_3px_0px_0px_#0f172a] dark:shadow-[3px_3px_0px_0px_#000000] hover:bg-amber-100 dark:hover:bg-[#313131] transition-transform active:scale-[0.98]"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span className="truncate">arthpk09@gmail.com</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-[10px] uppercase shrink-0">
                  {emailCopied ? (
                    <>
                      <Check className="w-3 h-3" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Email
                    </>
                  )}
                </span>
              </button>

              <div className="flex flex-wrap gap-2.5">
                {[
                  {
                    name: "GitHub",
                    href: "https://github.com/arthist03",
                    icon: Github,
                  },
                  {
                    name: "LinkedIn",
                    href: "https://linkedin.com/in/arthkadiya",
                    icon: Linkedin,
                  },
                  {
                    name: "Resume",
                    href: "/resume.html",
                    icon: FileText,
                  },
                ].map((social) => (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border-2 border-slate-900 dark:border-neutral-300 bg-white dark:bg-[#272727] text-slate-900 dark:text-white font-mono-code text-xs font-bold uppercase tracking-wider shadow-[3px_3px_0px_0px_#0f172a] dark:shadow-[3px_3px_0px_0px_#000000] hover:bg-amber-200 dark:hover:bg-amber-400 dark:hover:text-slate-950 transition-transform active:scale-95"
                  >
                    <social.icon className="w-4 h-4 shrink-0" />
                    <span>{social.name}</span>
                  </a>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Form Side (Span 3) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="neobrutal-card p-5 sm:p-8 bg-white dark:bg-[#1f1f1f] lg:col-span-3 w-full"
          >
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              className="space-y-6"
            >
              <div className="hidden" aria-hidden="true">
                <input type="hidden" name="to_name" value="Arth Kadiya" />
                <input
                  type="text"
                  name="website_url"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              <div>
                <label
                  htmlFor="user_name"
                  className="block text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-2"
                >
                  [Name]
                </label>
                <input
                  type="text"
                  id="user_name"
                  name="user_name"
                  placeholder="Your Name"
                  maxLength={120}
                  className="w-full px-4 py-3 rounded-lg border-[3px] border-slate-900 dark:border-neutral-300 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 bg-white dark:bg-[#181818] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 shadow-[3px_3px_0px_0px_#0f172a] dark:shadow-[3px_3px_0px_0px_#000000] focus:translate-x-[1px] focus:translate-y-[1px] focus:shadow-[1.5px_1.5px_0px_0px_#0f172a] dark:focus:shadow-[1.5px_1.5px_0px_0px_#000000]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="user_email"
                  className="block text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300 mb-2"
                >
                  [Email]
                </label>
                <input
                  type="email"
                  id="user_email"
                  name="user_email"
                  placeholder="name@example.com"
                  maxLength={254}
                  onBlur={(e) => {
                    const val = e.currentTarget.value.trim();
                    setEmailHint(
                      val && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)
                        ? "Please enter a valid email address (e.g. name@domain.com)."
                        : ""
                    );
                  }}
                  onChange={() => {
                    if (emailHint) setEmailHint("");
                  }}
                  className="w-full px-4 py-3 rounded-lg border-[3px] border-slate-900 dark:border-neutral-300 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 bg-white dark:bg-[#181818] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 shadow-[3px_3px_0px_0px_#0f172a] dark:shadow-[3px_3px_0px_0px_#000000] focus:translate-x-[1px] focus:translate-y-[1px] focus:shadow-[1.5px_1.5px_0px_0px_#0f172a] dark:focus:shadow-[1.5px_1.5px_0px_0px_#000000]"
                  required
                />
                {emailHint && (
                  <p className="mt-1.5 text-[11px] font-mono-code font-semibold text-red-600 dark:text-red-400">
                    {emailHint}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="message"
                    className="block text-xs font-mono-code font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-300"
                  >
                    [Message]
                  </label>
                  <span className="text-[11px] font-mono-code text-slate-500 dark:text-neutral-400 tabular-nums">
                    {messageLen} / 2000
                  </span>
                </div>
                <textarea
                  id="message"
                  name="message"
                  rows={4}
                  placeholder="Let me know what you'd like to collaborate on..."
                  maxLength={2000}
                  onChange={(e) => setMessageLen(e.currentTarget.value.length)}
                  className="w-full px-4 py-3 rounded-lg border-[3px] border-slate-900 dark:border-neutral-300 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 bg-white dark:bg-[#181818] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 shadow-[3px_3px_0px_0px_#0f172a] dark:shadow-[3px_3px_0px_0px_#000000] focus:translate-x-[1px] focus:translate-y-[1px] focus:shadow-[1.5px_1.5px_0px_0px_#0f172a] dark:focus:shadow-[1.5px_1.5px_0px_0px_#000000]"
                  required
                />
              </div>

              {submitStatus.type && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`text-xs font-mono-code font-bold p-3 rounded-lg border-2 space-y-2 ${
                    submitStatus.type === "success"
                      ? "bg-emerald-100 dark:bg-emerald-950/60 border-emerald-600 text-emerald-900 dark:text-emerald-200"
                      : "bg-red-100 dark:bg-red-950/60 border-red-600 text-red-900 dark:text-red-200"
                  }`}
                >
                  <p>{submitStatus.message}</p>
                  {submitStatus.mailtoHref && (
                    <a
                      href={submitStatus.mailtoHref}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-slate-900 text-white text-[11px] whitespace-nowrap hover:bg-black"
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
                className="w-full py-3.5 rounded-lg bg-amber-200 dark:bg-amber-400 text-slate-900 hover:bg-amber-300 dark:hover:bg-amber-500 border-[3px] border-slate-900 dark:border-white font-bold text-xs font-mono-code uppercase tracking-wider whitespace-nowrap transition-all shadow-[4px_4px_0px_0px_#0f172a] dark:shadow-[4px_4px_0px_0px_#000000] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#0f172a] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[1px_1px_0px_0px_#0f172a] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Send className="w-4 h-4 shrink-0" />
                )}
                <span>Send Message</span>
              </button>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default Contact;