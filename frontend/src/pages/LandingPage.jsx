import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Brain,
  ChevronRight,
  Clock,
  Cpu,
  FileText,
  GitCompareArrows,
  Layers,
  Lock,
  Menu,
  Ruler,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react'
import HoloBrain3D from '../components/HoloBrain3D'

const BRAIN_REGIONS = [
  {
    id: 'frontal',
    name: 'Frontal Lobe',
    color: '#60a5fa',
    x: '39%',
    y: '28%',
    desc: 'Governs executive function, voluntary movement, decision-making, planning, and personality.',
  },
  {
    id: 'cerebrum',
    name: 'Cerebrum',
    color: '#38bdf8',
    x: '49%',
    y: '20%',
    desc: 'The largest outer region of the brain, responsible for conscious thought, language, sensory processing, and motor control.',
  },
  {
    id: 'parietal',
    name: 'Parietal Lobe',
    color: '#34d399',
    x: '59%',
    y: '28%',
    desc: 'Processes touch, temperature, spatial awareness, and multisensory integration.',
  },
  {
    id: 'temporal',
    name: 'Temporal Lobe',
    color: '#fbbf24',
    x: '47%',
    y: '46%',
    desc: 'Supports memory formation, auditory perception, and language comprehension.',
  },
  {
    id: 'occipital',
    name: 'Occipital Lobe',
    color: '#c084fc',
    x: '68%',
    y: '44%',
    desc: 'Dedicated primary visual processing centre interpreting colour, shape, and motion.',
  },
  {
    id: 'cerebellum',
    name: 'Cerebellum',
    color: '#fb7185',
    x: '62%',
    y: '62%',
    desc: 'Coordinates precision motor control, posture, balance, and procedural learning.',
  },
  {
    id: 'brainstem',
    name: 'Brainstem',
    color: '#22d3ee',
    x: '53%',
    y: '72%',
    desc: 'Connects the cerebrum to the spinal cord, regulating vital autonomic functions including respiration and heart rate.',
  },
]

const CHALLENGES = [
  {
    num: '01',
    icon: ScanLine,
    title: 'Identifying Suspicious Regions',
    body: 'Subtle hyperintense lesions and early structural anomalies can span small fractions of complex multi-slice MRI volumes.',
    solution: 'Dual-mode detection pairs trained ResNet18 + Grad-CAM hooks with adaptive brain-mask intensity analysis.',
  },
  {
    num: '02',
    icon: Ruler,
    title: 'Boundaries & Dimensions',
    body: 'Estimating tumour borders, axis lengths, and physical volume manually across slices is time-intensive and variable.',
    solution: 'Automated contour overlays and DICOM/NIfTI voxel-spacing math compute calibrated mm and cm³ metrics.',
  },
  {
    num: '03',
    icon: GitCompareArrows,
    title: 'Comparing Over Time',
    body: 'Tracking subtle progression across visits requires aligning dates, imaging sequences, and prior measurements.',
    solution: 'Split-screen baseline vs. current comparison calculates deltas and plots longitudinal timeline trends.',
  },
  {
    num: '04',
    icon: Users,
    title: 'Organised Patient Records',
    body: 'Disconnected folders and static screenshots hinder collaborative, auditable clinical imaging reviews.',
    solution: 'JWT-protected patient records unify scans, segmentation masks, clinician notes, and printable reports.',
  },
]

const WORKFLOW_STEPS = [
  { num: '01', icon: Upload, title: 'Upload MRI Scan', desc: 'Securely ingest PNG, JPG, DICOM (.dcm), or 3D NIfTI (.nii/.nii.gz) scans under a patient record.' },
  { num: '02', icon: Cpu, title: 'AI-Assisted Detection', desc: 'Run MRI verification and ResNet18 classification when checkpoints are loaded, or clearly labeled heuristic analysis.' },
  { num: '03', icon: Layers, title: 'Tumour Segmentation', desc: 'Generate colour-coded overlays, crisp boundary contours, binary masks, and interactive slice views.' },
  { num: '04', icon: Ruler, title: 'Size & Volume Analysis', desc: 'Multiply segmented voxels by DICOM/NIfTI spacing (dx × dy × dz) to report physical mm and cm³ metrics.' },
  { num: '05', icon: GitCompareArrows, title: 'Previous MRI Comparison', desc: 'Compare baseline and follow-up scans side by side with automated delta tables and timeline graphs.' },
  { num: '06', icon: FileText, title: 'Review & Store Results', desc: 'Add radiologist notes, sign off review status, save comparisons, and export printable reports.' },
]

export default function LandingPage() {
  const [activeRegion, setActiveRegion] = useState(BRAIN_REGIONS[0])
  const [mobileMenu, setMobileMenu] = useState(false)

  return (
    <div className="min-h-screen bg-[#02050f] text-slate-100 overflow-x-hidden">
      {/* Navigation */}
      <header className="fixed top-0 inset-x-0 z-50 px-4 sm:px-8 pt-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <a href="#hero" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/30 to-cyan-400/20 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.28)]">
              <Brain className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="leading-tight">
              <div className="font-display font-bold tracking-wider text-sm text-white">
                NEUROSCAN <span className="text-cyan-400">AI</span>
              </div>
              <div className="text-[10px] tracking-widest uppercase text-slate-400">
                Intelligent MRI Lab
              </div>
            </div>
          </a>

          <nav className="hidden lg:flex items-center gap-1 glass-pill rounded-full px-2 py-1.5">
            {[
              ['About', '#about'],
              ['Anatomy', '#anatomy'],
              ['Technology', '#workflow'],
              ['Features', '#features'],
              ['How It Works', '#workflow'],
            ].map(([label, href]) => (
              <a
                key={label}
                href={href}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-cyan-200 hover:bg-cyan-400/10 transition-colors"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            <Link
              to="/login"
              className="glass-pill rounded-full px-4 py-2 text-xs font-medium text-slate-200 hover:text-white hover:border-cyan-400/50 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/login?mode=register"
              className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-semibold px-4 py-2 text-xs shadow-[0_0_24px_rgba(56,189,248,0.38)] transition-all"
            >
              Get Started
            </Link>
          </div>

          <button
            onClick={() => setMobileMenu((v) => !v)}
            className="sm:hidden glass-pill p-2 rounded-xl text-cyan-200"
            aria-label="Toggle Menu"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="sm:hidden mt-3 glass-panel rounded-2xl p-4 space-y-2">
            {[
              ['About', '#about'],
              ['Anatomy', '#anatomy'],
              ['Features', '#features'],
              ['How It Works', '#workflow'],
            ].map(([label, href]) => (
              <a
                key={label}
                href={href}
                onClick={() => setMobileMenu(false)}
                className="block px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-cyan-500/10"
              >
                {label}
              </a>
            ))}
            <div className="pt-2 flex gap-2">
              <Link
                to="/login"
                className="flex-1 text-center rounded-xl border border-cyan-500/30 py-2 text-xs font-medium text-cyan-200"
              >
                Sign In
              </Link>
              <Link
                to="/login?mode=register"
                className="flex-1 text-center rounded-xl bg-cyan-400 text-slate-950 py-2 text-xs font-semibold"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* SECTION 1: CINEMATIC 3D HERO */}
      <section
        id="hero"
        className="relative min-h-screen flex flex-col justify-between pt-24 pb-8 px-4 sm:px-8 overflow-hidden"
      >
        {/* Ambient radial lights */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.16)_0%,rgba(2,5,15,0)_62%)]" />
        <div className="pointer-events-none absolute inset-0 grid-bg opacity-45" />

        {/* Central 3D Holographic Brain Canvas */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-full h-full max-w-[1150px] max-h-[820px] opacity-95">
            <HoloBrain3D />
          </div>
        </div>

        {/* Floating Technical Callout Labels */}
        <div className="pointer-events-none hidden xl:block">
          <div className="absolute top-32 right-12 text-right font-mono text-[10px] tracking-widest text-cyan-300/75 space-y-1">
            <div className="flex items-center justify-end gap-2">
              <span className="w-8 h-px bg-cyan-400/50" />
              NEURAL TOPOLOGY · 3D MESH
            </div>
            <div className="text-slate-500">DICOM / NIFTI READY · VOXEL PRECISION</div>
          </div>
          <div className="absolute bottom-36 right-12 text-right font-mono text-[10px] tracking-widest text-sky-300/70 space-y-1">
            <div>MODALITY: T1 · T1c · T2 · FLAIR</div>
            <div className="text-slate-500">CLINICAL DECISION-SUPPORT SYSTEM</div>
          </div>
        </div>

        {/* Hero Copy Overlay */}
        <div className="relative z-10 max-w-7xl mx-auto w-full flex-1 flex flex-col justify-center pointer-events-none">
          <div className="max-w-xl space-y-6 pointer-events-auto">
            <div className="inline-flex items-center gap-2 glass-pill rounded-full px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-widest text-cyan-300">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              NeuroScan AI · Clinical Research Platform
            </div>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-bold tracking-tight leading-[1.02]">
              <span className="block text-white glow-text">UNDERSTAND</span>
              <span className="block text-white">THE BRAIN.</span>
              <span className="block outline-title mt-1">REVEAL WHAT</span>
              <span className="block bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
                MATTERS.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300/90 leading-relaxed max-w-lg">
              AI-powered brain MRI analysis designed to help medical professionals examine,
              visualise and monitor potential brain abnormalities with greater clarity.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-semibold px-6 py-3 text-sm shadow-[0_0_32px_rgba(34,211,238,0.35)] transition-all"
              >
                Explore Platform <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                to="/login?mode=register"
                className="inline-flex items-center gap-2 glass-pill rounded-full px-6 py-3 text-sm font-medium text-cyan-100 hover:border-cyan-400/60 hover:bg-cyan-400/10 transition-all"
              >
                Get Started
              </Link>
            </div>
            <p className="text-[11px] font-mono text-slate-400/80 pt-1">
              Drag the 3D holographic brain to inspect · Decision-support tool for authorised professionals
            </p>
          </div>
        </div>

        {/* Bottom glass strip (NeuroVista inspiration) + scroll hint */}
        <div className="relative z-10 max-w-7xl mx-auto w-full space-y-4">
          <div className="glass-panel rounded-2xl p-2 grid grid-cols-2 lg:grid-cols-5 gap-2">
            {[
              { icon: ScanLine, label: 'Tumour Detection', sub: 'Segmentation overlays', to: '#features' },
              { icon: Ruler, label: 'Size & Volume', sub: 'Calibrated voxel math', to: '#features' },
              { icon: GitCompareArrows, label: 'MRI Comparison', sub: 'Baseline vs. follow-up', to: '#features' },
              { icon: Users, label: 'Patient History', sub: 'Protected timelines', to: '#features' },
              { icon: ShieldCheck, label: 'Secure Access', sub: 'JWT + audit trail', to: '/login' },
            ].map(({ icon: Icon, label, sub, to }) =>
              to.startsWith('#') ? (
                <a
                  key={label}
                  href={to}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 hover:bg-cyan-500/10 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-cyan-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{sub}</div>
                  </div>
                </a>
              ) : (
                <Link
                  key={label}
                  to={to}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 hover:bg-cyan-500/10 transition-colors col-span-2 lg:col-span-1"
                >
                  <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-sky-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{sub}</div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-cyan-400 ml-auto" />
                </Link>
              )
            )}
          </div>

          <div className="flex justify-center">
            <a
              href="#about"
              className="inline-flex flex-col items-center gap-1 text-[10px] font-mono tracking-widest uppercase text-slate-400 hover:text-cyan-300 transition-colors"
            >
              <span>Scroll</span>
              <ArrowDown className="w-3.5 h-3.5 animate-bounce text-cyan-400" />
            </a>
          </div>
        </div>
      </section>

      {/* SECTION 2: ABOUT — SEEING BEYOND THE SCAN */}
      <section id="about" className="relative py-24 px-4 sm:px-8 border-t border-cyan-500/10">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <div className="relative rounded-3xl overflow-hidden border border-cyan-500/20 glow-blue bg-[#020612]">
            <img
              src="/images/mri-story.jpg"
              alt="Volumetric axial brain MRI holographic slices"
              className="w-full h-auto object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#02050f] via-transparent to-transparent opacity-60" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-cyan-200/90">
              <span>MULTI-SLICE AXIAL VOLUMETRY</span>
              <span className="glass-pill rounded-full px-2.5 py-0.5">NON-INVASIVE IMAGING</span>
            </div>
          </div>

          <div className="space-y-5">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">
              01 · About NeuroScan AI
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-white leading-tight">
              SEEING BEYOND <span className="text-cyan-400">THE SCAN.</span>
            </h2>
            <div className="space-y-4 text-sm sm:text-base text-slate-300 leading-relaxed">
              <p>
                Brain MRI scans provide important insights into the structure of the brain and help
                medical professionals examine abnormalities.
              </p>
              <p>
                However, analysing medical images, identifying suspicious regions, measuring tumour
                dimensions and comparing scans across multiple visits can involve detailed and
                time-consuming work.
              </p>
              <p>
                Medical professionals need organised imaging records, clear visualisation and
                reliable tools to review changes over time.
              </p>
              <p className="text-cyan-100/90">
                NeuroScan AI brings these capabilities together in one integrated platform —
                combining AI-assisted image analysis, tumour segmentation, quantitative measurements
                and patient-specific MRI history to support a more organised review process.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: INTERACTIVE HUMAN BRAIN ANATOMY */}
      <section id="anatomy" className="relative py-24 px-4 sm:px-8 border-t border-cyan-500/10 bg-gradient-to-b from-[#02050f] via-[#040c22] to-[#02050f]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">
              02 · Functional Brain Anatomy
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight">
              THE MOST COMPLEX SYSTEM. NOW, EXPLORED THROUGH{' '}
              <span className="text-cyan-400">INTELLIGENT IMAGING.</span>
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Magnetic Resonance Imaging (MRI) uses magnetic fields and radio waves to produce
              high-resolution cross-sectional maps of soft brain tissue without invasive procedures
              or ionising radiation. Select or hover a brain region below to inspect its role.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-center">
            {/* Interactive anatomy visual with glowing pins */}
            <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-cyan-500/20 bg-[#02050f] glow-blue">
              <img
                src="/images/anatomy-brain.jpg"
                alt="Holographic color-coded human brain anatomy"
                className="w-full h-auto block"
              />
              {BRAIN_REGIONS.map((region) => {
                const isActive = activeRegion.id === region.id
                return (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => setActiveRegion(region)}
                    onMouseEnter={() => setActiveRegion(region)}
                    style={{ left: region.x, top: region.y }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer focus:outline-none"
                    aria-label={region.name}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full border-2 border-white transition-transform duration-200 ${
                        isActive ? 'scale-125' : 'opacity-80 hover:scale-110'
                      }`}
                      style={{
                        backgroundColor: region.color,
                        boxShadow: `0 0 ${isActive ? 22 : 12}px ${region.color}`,
                      }}
                    />
                    <span
                      className={`pointer-events-none hidden sm:block absolute left-5 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-mono tracking-wide border transition-opacity ${
                        isActive
                          ? 'opacity-100 bg-slate-950/90 text-white border-white/30'
                          : 'opacity-0 group-hover:opacity-100 bg-slate-950/80 text-slate-200 border-slate-700'
                      }`}
                    >
                      {region.name}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Active region detail & selector list */}
            <div className="lg:col-span-5 space-y-4">
              <div className="glass-panel rounded-2xl p-6 space-y-3 glow-blue">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{
                      backgroundColor: activeRegion.color,
                      boxShadow: `0 0 14px ${activeRegion.color}`,
                    }}
                  />
                  <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
                    Selected Region
                  </span>
                </div>
                <h3 className="font-display text-2xl font-bold text-white">{activeRegion.name}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{activeRegion.desc}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BRAIN_REGIONS.map((region) => {
                  const isActive = activeRegion.id === region.id
                  return (
                    <button
                      key={region.id}
                      type="button"
                      onClick={() => setActiveRegion(region)}
                      onMouseEnter={() => setActiveRegion(region)}
                      className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-cyan-500/30'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: region.color }}
                      />
                      {region.name}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: CHALLENGES */}
      <section className="py-24 px-4 sm:px-8 border-t border-cyan-500/10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">
              03 · Clinical Challenge
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-white">
              FROM COMPLEX IMAGES TO <span className="text-cyan-400">CLEARER INSIGHTS.</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {CHALLENGES.map(({ num, icon: Icon, title, body, solution }) => (
              <div
                key={num}
                className="glass-panel rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-cyan-400/40 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-cyan-300" />
                    </div>
                    <span className="font-mono text-xs text-cyan-400/80">{num}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{body}</p>
                </div>
                <div className="pt-4 border-t border-slate-800/80 text-xs text-cyan-200/90 leading-relaxed">
                  {solution}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: HOW IT WORKS */}
      <section id="workflow" className="py-24 px-4 sm:px-8 border-t border-cyan-500/10 bg-[#03091a]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">
              04 · Workflow Architecture
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-white">
              HOW NEUROSCAN AI WORKS
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {WORKFLOW_STEPS.map(({ num, icon: Icon, title, desc }) => (
              <div
                key={num}
                className="relative glass-panel rounded-2xl p-6 space-y-4 hover:-translate-y-1 hover:border-cyan-400/45 transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold text-cyan-400/90">{num}</span>
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-cyan-300" />
                  </div>
                </div>
                <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: CORE FEATURES */}
      <section id="features" className="py-24 px-4 sm:px-8 border-t border-cyan-500/10">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">
              05 · Core Capabilities
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-white">
              BUILT FOR MODERN NEURO-IMAGING.
            </h2>
          </div>

          <FeatureShowcase
            tag="Feature 01"
            title="AI Tumour Detection & Segmentation"
            bullets={[
              'Identify potential tumour regions across 2D slices and 3D NIfTI volumes.',
              'Highlight electric-blue & cyan segmentation boundaries over original MRI scans.',
              'Inspect overlays, contours, binary masks, and Grad-CAM heatmaps (when trained checkpoints are loaded).',
            ]}
            image="/images/mri-story.jpg"
            alt="MRI segmentation slices"
          />

          <FeatureShowcase
            reverse
            tag="Feature 02"
            title="Tumour Size & 3D Volume Analysis"
            bullets={[
              'Calculate physical length, width, and height in mm from real spatial metadata.',
              'Compute volume via voxel count × spacing X × spacing Y × spacing Z.',
              'Render actual segmented voxel point clouds interactively in Three.js — or clearly flag uncalibrated scans.',
            ]}
            image="/images/anatomy-brain.jpg"
            alt="3D brain measurement visual"
          />

          <div className="grid md:grid-cols-2 gap-6">
            <div className="glass-panel rounded-3xl p-8 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center">
                <GitCompareArrows className="w-6 h-6 text-cyan-300" />
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-cyan-400">
                Feature 03
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                Previous MRI Comparison
              </h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Compare previous and current MRI scans side by side.</li>
                <li>• Quantify dimensional and volume differences across visits.</li>
                <li>• Save chronological comparisons and review progression charts.</li>
              </ul>
            </div>

            <div className="glass-panel rounded-3xl p-8 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <Users className="w-6 h-6 text-sky-300" />
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-sky-400">
                Feature 04
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                Patient History Management
              </h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Generate unique patient IDs and search records instantaneously.</li>
                <li>• Store MRI scans, segmentation masks, and saved comparisons securely.</li>
                <li>• Access printable medical reports behind JWT-protected routes.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: WHY NEUROSCAN AI */}
      <section className="py-20 px-4 sm:px-8 border-t border-cyan-500/10 bg-[#03091a]">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="text-center space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              ONE PLATFORM. A MORE CONNECTED{' '}
              <span className="text-cyan-400">MRI REVIEW WORKFLOW.</span>
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              [Activity, 'Integrated MRI analysis'],
              [Layers, 'Visual tumour segmentation'],
              [Ruler, 'Quantitative measurements'],
              [Clock, 'Historical scan comparison'],
              [FileText, 'Organised patient records'],
              [Lock, 'Secure professional access'],
            ].map(([Icon, text]) => (
              <div
                key={text}
                className="glass-panel rounded-2xl px-5 py-4 flex items-center gap-3.5"
              >
                <Icon className="w-5 h-5 text-cyan-400 shrink-0" />
                <span className="text-sm font-medium text-slate-100">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: IMPACT, VISION & CTA */}
      <section className="relative py-28 px-4 sm:px-8 border-t border-cyan-500/10 overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.18)_0%,rgba(2,5,15,0)_65%)]" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 glass-pill rounded-full px-3.5 py-1 text-[11px] font-mono uppercase tracking-widest text-cyan-300">
            <Sparkles className="w-3.5 h-3.5" /> Impact & Vision
          </div>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-white leading-tight">
            TECHNOLOGY THAT SUPPORTS <span className="text-cyan-400">BETTER-INFORMED CARE.</span>
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            NeuroScan AI aims to bring medical imaging, AI-assisted analysis and patient history
            into one connected workspace — helping medical professionals review imaging findings
            more efficiently, consistently, and transparently.
          </p>
          <div className="pt-4 space-y-4">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-300/80">
              Explore Intelligent MRI Analysis
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-bold px-8 py-3.5 text-sm shadow-[0_0_40px_rgba(34,211,238,0.42)] transition-all"
            >
              Access NeuroScan AI <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-cyan-500/15 bg-[#01030a] px-6 py-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <Brain className="w-5 h-5 text-cyan-400" />
              <span className="font-display font-bold tracking-wider text-white">
                NEUROSCAN <span className="text-cyan-400">AI</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 max-w-md">
              Clinical decision-support prototype only. Not an autonomous diagnostic system. All
              AI-generated outputs must be reviewed by qualified medical professionals.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-slate-400">
            <a href="#about" className="hover:text-cyan-300">About</a>
            <a href="#anatomy" className="hover:text-cyan-300">Anatomy</a>
            <a href="#workflow" className="hover:text-cyan-300">Technology</a>
            <a href="#features" className="hover:text-cyan-300">Features</a>
            <Link to="/login" className="hover:text-cyan-300">Sign In</Link>
            <span className="text-slate-600">Privacy · Authorised Use Only</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

function FeatureShowcase({ tag, title, bullets, image, alt, reverse = false }) {
  return (
    <div className={`grid lg:grid-cols-2 gap-10 items-center ${reverse ? 'lg:flex-row-reverse' : ''}`}>
      <div className={`space-y-5 ${reverse ? 'lg:order-2' : ''}`}>
        <div className="text-xs font-mono uppercase tracking-[0.25em] text-cyan-400">{tag}</div>
        <h3 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight">
          {title}
        </h3>
        <ul className="space-y-3 text-sm text-slate-300 leading-relaxed">
          {bullets.map((b) => (
            <li key={b} className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 shrink-0" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className={`rounded-3xl overflow-hidden border border-cyan-500/20 glow-blue bg-[#020612] ${reverse ? 'lg:order-1' : ''}`}>
        <img src={image} alt={alt} className="w-full h-auto object-cover" />
      </div>
    </div>
  )
}
