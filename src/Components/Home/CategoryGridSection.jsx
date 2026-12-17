'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { IoArrowForward } from 'react-icons/io5';

const EXPERTISE_CATEGORIES = [
  {
    id: 'api-impurity-standards',
    name: 'Impurity',
    href: '/products/category/api-impurity-standards',
    image: '/category-icons/expertise-impurity.jpg',
    topTint: 'bg-[#054233]',
  },
  {
    id: 'building-blocks',
    name: 'Building Blocks',
    href: '/products/category/building-blocks',
    image: '/category-icons/expertise-building-blocks.jpg',
    topTint: 'bg-[#f3f2fc]',
  },
  {
    id: 'cdmo',
    name: 'CDMO',
    href: '/services',
    image: '/category-icons/expertise-cdmo.jpg',
    topTint: 'bg-[#effcf8]',
  },
  {
    id: 'nitrosamines',
    name: 'Nitrosamines',
    href: '/products/category/nitrosamines',
    image: '/category-icons/expertise-nitrosamines.jpg',
    topTint: 'bg-[#f2effe]',
  },
  {
    id: 'peptides',
    name: 'Peptides',
    href: '/products/category/peptides',
    image: '/category-icons/expertise-peptides.jpg',
    topTint: 'bg-[#fff3e6]',
  },
  {
    id: 'speciality-chemicals',
    name: 'Speciality Chemicals',
    displayName: (
      <>
        Speciality<br />Chemicals
      </>
    ),
    href: '/products/category/speciality-chemicals',
    image: '/category-icons/expertise-speciality-chemicals.jpg',
    topTint: 'bg-[#eef6fe]',
  },
  {
    id: 'amino-acids',
    name: 'Amino Acids',
    href: '/products/category/amino-acids',
    image: '/category-icons/expertise-amino-acids.jpg',
    topTint: 'bg-[#edfbf6]',
  },
];

export default function CategoryGridSection() {
  return (
    <section className="relative pt-10 pb-14 sm:pt-14 sm:pb-16 overflow-hidden bg-gradient-to-b from-[#f3fbf9] via-[#f9fdfc] to-[#eef9f5]">
      {/* Subtle Ambient Corner Molecular Accents */}
      <div className="absolute -top-8 -left-10 w-64 h-64 rounded-full bg-emerald-200/25 blur-3xl pointer-events-none" />
      <div className="absolute -top-6 -right-10 w-72 h-72 rounded-full bg-teal-200/25 blur-3xl pointer-events-none" />

      {/* Decorative Faint Top-Left Molecular Watermark */}
      <svg
        width="180"
        height="140"
        viewBox="0 0 180 140"
        fill="none"
        className="hidden lg:block absolute top-2 left-0 text-emerald-500/15 pointer-events-none"
      >
        <circle cx="28" cy="48" r="10" fill="currentColor" />
        <circle cx="72" cy="24" r="7" fill="currentColor" />
        <circle cx="88" cy="70" r="9" fill="currentColor" />
        <circle cx="42" cy="102" r="8" fill="currentColor" />
        <circle cx="132" cy="48" r="6" fill="currentColor" />
        <line x1="28" y1="48" x2="72" y2="24" stroke="currentColor" strokeWidth="3" />
        <line x1="28" y1="48" x2="88" y2="70" stroke="currentColor" strokeWidth="3" />
        <line x1="28" y1="48" x2="42" y2="102" stroke="currentColor" strokeWidth="3" />
        <line x1="88" y1="70" x2="132" y2="48" stroke="currentColor" strokeWidth="3" />
      </svg>

      {/* Decorative Faint Top-Right Molecular Watermark */}
      <svg
        width="190"
        height="140"
        viewBox="0 0 190 140"
        fill="none"
        className="hidden lg:block absolute top-2 right-0 text-emerald-500/15 pointer-events-none"
      >
        <circle cx="152" cy="40" r="11" fill="currentColor" />
        <circle cx="106" cy="22" r="7" fill="currentColor" />
        <circle cx="114" cy="76" r="9" fill="currentColor" />
        <circle cx="162" cy="96" r="7" fill="currentColor" />
        <circle cx="64" cy="54" r="6" fill="currentColor" />
        <line x1="152" y1="40" x2="106" y2="22" stroke="currentColor" strokeWidth="3" />
        <line x1="152" y1="40" x2="114" y2="76" stroke="currentColor" strokeWidth="3" />
        <line x1="114" y1="76" x2="162" y2="96" stroke="currentColor" strokeWidth="3" />
        <line x1="114" y1="76" x2="64" y2="54" stroke="currentColor" strokeWidth="3" />
      </svg>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 sm:space-y-9">
        {/* Centered Header with Divider + Laboratory Flask Emblem */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex items-center justify-center w-full max-w-md gap-3">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-emerald-500/35 to-emerald-600/45" />
            <div className="w-9 h-9 rounded-full bg-white border border-emerald-600/40 shadow-xs flex items-center justify-center text-[#045d46]">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 3h6" />
                <path d="M10 3v5.5L5.2 17.4A2 2 0 0 0 7 20h10a2 2 0 0 0 1.8-2.6L14 8.5V3" />
                <path d="M7.5 15h9" />
              </svg>
            </div>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-emerald-500/35 to-emerald-600/45" />
          </div>

          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-extrabold tracking-tight text-[#0E2358] leading-tight">
            Our Areas of <span className="text-[#007a5c]">Expertise</span>
          </h2>

          <p className="text-xs sm:text-sm md:text-[15px] text-slate-600 max-w-xl leading-relaxed">
            Innovating across diverse domains to create a healthier, brighter future.
          </p>
        </div>

        {/* 7-Card Expertise Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-3.5 items-stretch">
          {EXPERTISE_CATEGORIES.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              prefetch={true}
              className={`${
                item.id === 'api-impurity-standards' ? 'col-span-2 md:col-span-2 lg:col-span-1' : 'col-span-1'
              } w-full flex flex-col rounded-[22px] overflow-hidden bg-white border border-slate-200/85 shadow-[0_8px_22px_rgba(14,35,88,0.06)] transition-all duration-300 group hover:-translate-y-1.5 hover:border-emerald-500/45 hover:shadow-[0_14px_30px_rgba(0,122,92,0.14)]`}
            >
              {/* Top Product / Science Visual with Smooth Curved Bottom Transition */}
              <div className={`relative w-full h-[132px] sm:h-[142px] ${item.topTint} overflow-hidden shrink-0`}>
                <Image
                  src={item.image}
                  alt={item.name}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 180px"
                  className="object-cover object-center group-hover:scale-105 transition-transform duration-500 ease-out"
                />

                {/* Subtle top-edge sheen */}
                <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-transparent pointer-events-none" />

                {/* Smooth Upward White Arch Divider at Bottom of Image */}
                <svg
                  viewBox="0 0 200 22"
                  preserveAspectRatio="none"
                  className="absolute -bottom-px left-0 w-full h-5 pointer-events-none"
                >
                  <path d="M0,20 Q100,4 200,20 L200,22 L0,22 Z" fill="#ffffff" />
                </svg>
              </div>

              {/* Lower Card Body: Centered Title + Explore Pill */}
              <div className="flex-1 bg-white px-2.5 pt-1.5 pb-4 flex flex-col items-center justify-between text-center gap-2.5">
                <div className="min-h-[36px] flex items-center justify-center">
                  <h3 className="text-[13px] sm:text-[13.5px] font-bold text-[#0E2358] leading-snug tracking-tight group-hover:text-[#007a5c] transition-colors">
                    {item.displayName || item.name}
                  </h3>
                </div>

                <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold px-3.5 py-1.5 rounded-full bg-white text-[#0E2358] border border-slate-300/90 shadow-2xs group-hover:bg-[#065f46] group-hover:text-white group-hover:border-[#065f46] transition-all duration-200">
                  <span>Explore</span>
                  <IoArrowForward size={11} className="group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Full-Width Custom Synthesis & Bulk Orders Banner with Curved Flask Photo Left + Emerald Body Right */}
        <div className="relative rounded-[22px] sm:rounded-[26px] overflow-hidden bg-[#023b2c] shadow-[0_16px_42px_rgba(2,59,44,0.22)] border border-emerald-500/20 min-h-[168px] sm:min-h-[182px] flex items-stretch">
          {/* Left Laboratory Glassware Photo */}
          <div className="hidden md:block relative w-[36%] lg:w-[34%] shrink-0 overflow-hidden">
            <Image
              src="/category-icons/expertise-banner-flasks.jpg"
              alt="Laboratory Erlenmeyer Flasks"
              fill
              sizes="(max-width: 1024px) 36vw, 420px"
              className="object-cover object-center scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-transparent pointer-events-none" />
          </div>

          {/* Sweeping Curved S-Wave Overlap into Dark Emerald Gradient */}
          <div className="relative flex-1 flex flex-col lg:flex-row lg:items-center justify-between gap-5 p-6 sm:p-8 lg:pl-10 lg:pr-9 bg-gradient-to-r from-[#023a2b] via-[#04523d] to-[#0a6d52]">
            {/* Curved SVG Wave Bridge Overlapping the Left Photo */}
            <svg
              viewBox="0 0 120 200"
              preserveAspectRatio="none"
              className="hidden md:block absolute top-0 -left-[92px] w-[94px] h-full pointer-events-none"
            >
              <path
                d="M120,0 L120,200 L0,200 C55,155 48,45 120,0 Z"
                fill="#023a2b"
              />
            </svg>

            {/* Faint Hexagonal Molecular Lattice Watermark on Right */}
            <svg
              width="210"
              height="180"
              viewBox="0 0 210 180"
              fill="none"
              className="hidden sm:block absolute right-0 top-0 h-full text-emerald-300/12 pointer-events-none"
            >
              <polygon points="150,20 176,35 176,65 150,80 124,65 124,35" stroke="currentColor" strokeWidth="1.8" />
              <polygon points="196,65 222,80 222,110 196,125 170,110 170,80" stroke="currentColor" strokeWidth="1.8" />
              <polygon points="150,110 176,125 176,155 150,170 124,155 124,125" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="150" cy="20" r="3.5" fill="currentColor" />
              <circle cx="176" cy="65" r="3.5" fill="currentColor" />
              <circle cx="124" cy="65" r="3.5" fill="currentColor" />
              <circle cx="150" cy="110" r="3.5" fill="currentColor" />
            </svg>

            {/* Banner Copy */}
            <div className="relative z-10 space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0e7458]/70 border border-emerald-400/25 text-[10px] font-mono font-bold tracking-wider text-emerald-200 uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse" />
                <span>CAN&apos;T FIND WHAT YOU NEED?</span>
              </div>
              <h3 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold text-white tracking-tight leading-snug">
                Custom Synthesis &amp; <span className="text-[#4ade80]">Bulk Orders</span>
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed max-w-xl">
                From target structure synthesis and impurity profiling to bulk commercial sourcing, connect directly with our specialized chemistry laboratory.
              </p>
            </div>

            {/* Divider + Contact Us Pill Button */}
            <div className="relative z-10 flex items-center gap-6 shrink-0">
              <span className="hidden lg:block w-px h-14 bg-white/15" />
              <Link
                href="/contact"
                prefetch={true}
                className="bg-white text-[#0E2358] text-xs sm:text-[13px] font-bold pl-5 pr-2.5 py-2 rounded-full shadow-lg hover:bg-emerald-50 hover:scale-[1.03] transition-all inline-flex items-center gap-3 group shrink-0"
              >
                <span>Contact Us</span>
                <span className="w-7 h-7 rounded-full bg-[#0a7a5c] text-white flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
                  <IoArrowForward size={13} />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Bottom Flowing Emerald Wave Accent */}
      <svg
        viewBox="0 0 1440 54"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-7 sm:h-10 pointer-events-none opacity-80"
      >
        <path
          d="M0,22 C280,52 620,6 960,28 C1180,42 1320,18 1440,10 L1440,54 L0,54 Z"
          fill="#065f46"
          fillOpacity="0.12"
        />
        <path
          d="M0,36 C360,12 740,54 1120,26 C1280,14 1380,28 1440,32 L1440,54 L0,54 Z"
          fill="#059669"
          fillOpacity="0.10"
        />
      </svg>
    </section>
  );
}
