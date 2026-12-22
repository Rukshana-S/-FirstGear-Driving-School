import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  Mail,
  Menu,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import { CSV_COURSES } from '../data/csvDataset';

const HIGHLIGHTS = [
  {
    title: 'Expert Instructors',
    description:
      'Learn alongside qualified driving instructors focused on safe, confident road habits.',
    icon: UserCheck,
    bgClass: 'bg-[#F7C8D3]/50 text-[#2D3A47]',
  },
  {
    title: 'Structured Driving Courses',
    description:
      'Clear lesson packages tailored for two-wheelers, new car learners, and licence holders.',
    icon: BookOpen,
    bgClass: 'bg-[#A9B7C6]/35 text-[#2D3A47]',
  },
  {
    title: 'Flexible Lesson Bookings',
    description:
      'Organized session scheduling that aligns learners, instructors, and training vehicles.',
    icon: CalendarDays,
    bgClass: 'bg-[#A8B58A]/35 text-[#2D3A47]',
  },
  {
    title: 'Learner Progress Tracking',
    description:
      'Monitor completed lessons, covered topics, and skill evaluations after every session.',
    icon: TrendingUp,
    bgClass: 'bg-[#FFF7E6] text-[#2D3A47] border border-[#E4DCCB]',
  },
];

const WHY_ITEMS = [
  {
    title: 'Professional Training',
    description:
      'Calm, practical instruction designed to build real-world confidence behind the wheel.',
  },
  {
    title: 'Organized Lesson Scheduling',
    description:
      'Clear booking timelines with assigned instructors and school vehicles.',
  },
  {
    title: 'Learner Progress Visibility',
    description:
      'Track completed sessions, remaining lessons, and skill-by-skill instructor remarks.',
  },
  {
    title: 'Instructor Guidance',
    description:
      'Focused feedback on vehicle control, steering, road awareness, and parking.',
  },
  {
    title: 'Transparent Course Information',
    description:
      'Upfront pricing, lesson counts, and session durations with no guesswork.',
  },
];

const STEPS = [
  'Register as a learner.',
  'Choose an available course.',
  'Attend scheduled driving lessons.',
  'Track your progress.',
  'Prepare for your licence test.',
];

export default function Home() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FFF7E6] text-[#2D3A47]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E4DCCB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#hero" aria-label="FirstGear Home">
            <BrandLogo />
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-[15px] font-medium text-[#2D3A47] md:flex"
          >
            <a
              href="#hero"
              className="hover:text-[#8B464E] transition-colors"
            >
              Home
            </a>
            <a
              href="#about"
              className="hover:text-[#8B464E] transition-colors"
            >
              About Us
            </a>
            <a
              href="#courses"
              className="hover:text-[#8B464E] transition-colors"
            >
              Courses
            </a>
            <a
              href="#why-firstgear"
              className="hover:text-[#8B464E] transition-colors"
            >
              Why FirstGear
            </a>
            <a
              href="#contact"
              className="hover:text-[#8B464E] transition-colors"
            >
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[#2D3A47] hover:bg-[#FFF7E6] transition-colors"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B46A72] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9C565E] transition-colors"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="rounded-lg p-2 text-[#2D3A47] hover:bg-[#FFF7E6] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#E4DCCB] bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-3 text-[15px] font-medium text-[#2D3A47]">
              <a
                href="#hero"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-[#8B464E]"
              >
                Home
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-[#8B464E]"
              >
                About Us
              </a>
              <a
                href="#courses"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-[#8B464E]"
              >
                Courses
              </a>
              <a
                href="#why-firstgear"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-[#8B464E]"
              >
                Why FirstGear
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-[#8B464E]"
              >
                Contact
              </a>
              <div className="flex gap-2 border-t border-[#E4DCCB] pt-3">
                <Link
                  to="/login"
                  className="flex-1 rounded-xl border border-[#E4DCCB] px-4 py-2 text-center font-semibold text-[#2D3A47]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="flex-1 rounded-xl bg-[#B46A72] px-4 py-2 text-center font-semibold text-white"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="hero" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E4DCCB] bg-[#2D3A47] shadow-sm lg:grid-cols-12">
          <div className="flex flex-col justify-center px-6 py-12 sm:px-10 sm:py-16 lg:col-span-7 lg:py-20">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#F7C8D3] px-3.5 py-1 text-xs font-semibold text-[#2D3A47]">
              FirstGear Driving Academy
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-tight">
              Your Journey Starts Here.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">
              Learn to drive with confidence through expert guidance, structured
              lessons and a smarter learning experience.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="#courses"
                className="inline-flex items-center gap-2 rounded-xl bg-[#B46A72] px-5 py-3 text-sm font-semibold text-white hover:bg-[#9C565E] transition-colors"
              >
                <span>Explore Courses</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFF7E6] px-5 py-3 text-sm font-semibold text-[#2D3A47] hover:bg-white transition-colors"
              >
                <span>Get Started</span>
              </Link>
            </div>
          </div>

          <div className="relative min-h-[260px] lg:col-span-5 lg:min-h-[420px]">
            <img
              src="/images/hero-driving.jpg"
              alt="Learner driver practising with an instructor in a modern training car"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* Quick Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#E4DCCB] bg-white p-5 shadow-xs"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.bgClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-[#2D3A47]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#374151]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* About FirstGear */}
      <section
        id="about"
        className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#E4DCCB] bg-white p-6 sm:p-10 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl bg-[#FFF7E6]">
            <img
              src="/images/about-driving.jpg"
              alt="Driving instructor reviewing lesson plan with a student beside a training vehicle"
              className="h-72 w-full object-cover sm:h-80"
            />
          </div>
          <div>
            <span className="inline-block rounded-full bg-[#F7C8D3]/60 px-3 py-1 text-xs font-semibold text-[#2D3A47]">
              About FirstGear
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#2D3A47] sm:text-3xl">
              Structured driver education built for clarity and confidence.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#374151]">
              FirstGear brings learners, instructors, and school coordinators
              together in one organized platform. From your first scooter or
              dual-control car lesson to tracking your road-test readiness, every
              session is scheduled clearly and recorded transparently.
            </p>
            <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold text-[#2D3A47]">
              <span className="inline-flex items-center gap-2 rounded-xl bg-[#A8B58A]/25 px-3 py-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#2D3A47]" />
                Dual-control &amp; scooter training
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-[#A9B7C6]/30 px-3 py-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#2D3A47]" />
                Skill-by-skill progress records
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Courses Section */}
      <section
        id="courses"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
      >
        <div className="max-w-2xl">
          <span className="inline-block rounded-full bg-[#F7C8D3]/60 px-3 py-1 text-xs font-semibold text-[#2D3A47]">
            Available Courses
          </span>
          <h2 className="mt-2.5 text-2xl font-bold tracking-tight text-[#2D3A47] sm:text-3xl">
            Driving courses tailored to your goals
          </h2>
          <p className="mt-2 text-[15px] text-[#374151]">
            Choose from our structured training packages with transparent fees
            and lesson durations.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CSV_COURSES.map((course) => (
            <div
              key={course.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E4DCCB] bg-white p-6 shadow-xs"
            >
              <div>
                <span className="inline-block rounded-full bg-[#A9B7C6]/30 px-2.5 py-0.5 text-xs font-semibold text-[#2D3A47]">
                  {course.vehicle_type}
                </span>
                <h3 className="mt-3 text-lg font-bold text-[#2D3A47]">
                  {course.name}
                </h3>
                <p className="mt-2 text-2xl font-bold text-[#2D3A47] tabular-nums">
                  ₹{course.price.toLocaleString()}
                </p>

                <div className="mt-4 space-y-2 border-t border-[#E4DCCB] pt-4 text-sm text-[#374151]">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 shrink-0 text-[#B46A72]" />
                    <span>{course.total_lessons} total lessons</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-[#B46A72]" />
                    <span>{course.lesson_duration} minutes per lesson</span>
                  </div>
                </div>
              </div>

              <Link
                to="/register"
                className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#B46A72] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9C565E] transition-colors"
              >
                <span>Register for Course</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Why Choose FirstGear */}
      <section
        id="why-firstgear"
        className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="rounded-3xl border border-[#E4DCCB] bg-white p-6 sm:p-10">
          <div className="max-w-2xl">
            <span className="inline-block rounded-full bg-[#A9B7C6]/35 px-3 py-1 text-xs font-semibold text-[#2D3A47]">
              Why Choose FirstGear
            </span>
            <h2 className="mt-2.5 text-2xl font-bold tracking-tight text-[#2D3A47] sm:text-3xl">
              Designed for calm, organized learning
            </h2>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[#E4DCCB] bg-[#FFF7E6]/60 p-5"
              >
                <div className="flex items-center gap-2 text-[#2D3A47]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#B46A72]" />
                  <h3 className="text-base font-semibold">{item.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#374151]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-[#2D3A47] p-6 text-white sm:p-10">
          <span className="inline-block rounded-full bg-[#F7C8D3] px-3 py-1 text-xs font-semibold text-[#2D3A47]">
            How It Works
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Five simple steps to your driving goals
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((step, index) => (
              <div
                key={step}
                className="rounded-2xl border border-white/15 bg-white/10 p-5"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#B46A72] text-sm font-bold text-white">
                  {index + 1}
                </span>
                <p className="mt-3 text-sm font-medium text-white">{step}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact & Footer */}
      <footer
        id="contact"
        className="mt-10 bg-[#2D3A47] text-white border-t border-white/10"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <BrandLogo lightText />
              <p className="mt-3 max-w-xs text-sm text-white/85">
                FirstGear Driving Academy — organized lessons, clear progress,
                and confident drivers.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F7C8D3]">
                Navigation
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-white/85">
                <li>
                  <a href="#hero" className="hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-white">
                    About Us
                  </a>
                </li>
                <li>
                  <a href="#courses" className="hover:text-white">
                    Courses
                  </a>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white">
                    Login
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F7C8D3]">
                Contact
              </h3>
              <div className="mt-3 space-y-2 text-sm text-white/85">
                <p className="inline-flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#F7C8D3]" />
                  <span>support@firstgear.com</span>
                </p>
                <p className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#F7C8D3]" />
                  <span>FirstGear Driving Academy Portal</span>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-white/15 pt-6 text-xs text-white/75">
            FirstGear Driving School Management System
          </div>
        </div>
      </footer>
    </div>
  );
}
