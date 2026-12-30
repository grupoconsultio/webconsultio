import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Instagram,
  Linkedin,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Film,
  Images,
  Play
} from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, Navigation, EffectCoverflow } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import 'swiper/css/effect-coverflow';

import {
  INITIAL_SOCIAL_POSTS,
  INSTAGRAM_URL,
  LINKEDIN_URL,
  normalizePostMedia
} from '../services/socialPostsService';
import { fetchLinkedinEmbeds } from '../services/linkedinEmbedsService';

const SocialPostCard = ({ post, onInteract }) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const videoRef = useRef(null);
  const mediaList = normalizePostMedia(post);
  const hasCarousel = mediaList.length > 1;
  const currentMedia = mediaList[slideIdx] || mediaList[0] || null;

  useEffect(() => {
    const vid = videoRef.current;
    if (currentMedia?.type !== 'video' || !vid) return;

    const tryPlay = () => {
      vid.defaultMuted = true;
      vid.muted = true;
      const p = vid.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    };

    tryPlay();

    // Reproducir automáticamente al entrar en pantalla o al cambiar de slide
    let observer;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              tryPlay();
            }
          });
        },
        { threshold: 0.25 }
      );
      observer.observe(vid);
    }

    return () => {
      if (observer) observer.disconnect();
    };
  }, [currentMedia?.url, currentMedia?.type]);

  const isIg = (post.platform || '').toLowerCase() === 'instagram';
  const PlatformIcon = isIg ? Instagram : Linkedin;
  const targetUrl = post.postUrl || (isIg ? INSTAGRAM_URL : LINKEDIN_URL);

  const prevSlide = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onInteract?.();
    setSlideIdx((prev) => (prev === 0 ? mediaList.length - 1 : prev - 1));
  };

  const nextSlide = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onInteract?.();
    setSlideIdx((prev) => (prev === mediaList.length - 1 ? 0 : prev + 1));
  };

  return (
    <div
      className="olivia-card overflow-hidden flex flex-col justify-between group h-full"
      onTouchStart={() => onInteract?.()}
    >
      <div>
        {/* Media Container con proporción de feed (4:5) y object-contain para no cortar la imagen */}
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#031518] border-b border-white/10">
          {currentMedia ? (
            currentMedia.type === 'video' ? (
              <video
                ref={videoRef}
                key={currentMedia.url}
                src={currentMedia.url}
                poster={currentMedia.poster || undefined}
                autoPlay
                muted
                loop
                controls
                playsInline
                preload="auto"
                onCanPlay={(e) => {
                  e.currentTarget.muted = true;
                  e.currentTarget.play().catch(() => {});
                }}
                onLoadedData={(e) => {
                  e.currentTarget.muted = true;
                  e.currentTarget.play().catch(() => {});
                }}
                onClick={() => onInteract?.()}
                onVolumeChange={(e) => {
                  if (!e.currentTarget.muted) onInteract?.();
                }}
                className="w-full h-full object-contain bg-black swiper-no-swiping"
              />
            ) : (
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full h-full cursor-pointer relative"
                aria-label={`Ver ${post.title} en ${isIg ? 'Instagram' : 'LinkedIn'}`}
              >
                <img
                  src={currentMedia.url}
                  alt={post.title}
                  className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-[1.02]"
                />
                {currentMedia.isReelCover && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/15 group-hover:bg-black/30 transition-colors">
                    <div className="w-14 h-14 rounded-full bg-[#041B1F]/85 border border-[var(--color-brand-cyan)]/60 text-[var(--color-brand-cyan)] flex items-center justify-center shadow-[0_0_25px_rgba(40,230,255,0.35)] group-hover:scale-110 transition-transform">
                      <Play size={22} className="ml-0.5 fill-current" />
                    </div>
                  </div>
                )}
              </a>
            )
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#074F57] via-[#04282D] to-[#041B1F] flex items-center justify-center">
              <img
                src="/brand/isologo-cyan-lime.png"
                alt="Consultio"
                className="w-16 h-16 opacity-60 object-contain"
              />
            </div>
          )}

          {/* Top badges */}
          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-display font-bold uppercase tracking-wider backdrop-blur-md border ${
                isIg
                  ? 'bg-black/70 border-white/20 text-white'
                  : 'bg-[#041B1F]/85 border-[var(--color-brand-cyan)]/40 text-[var(--color-brand-cyan)]'
              }`}
            >
              <PlatformIcon size={11} />
              <span>{isIg ? 'Instagram' : 'LinkedIn'}</span>
            </span>

            <div className="flex items-center gap-1.5">
              {hasCarousel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-white text-[10px] font-mono">
                  <Images size={10} className="text-[var(--color-brand-cyan)]" />
                  {slideIdx + 1}/{mediaList.length}
                </span>
              )}
              {!hasCarousel && currentMedia?.type === 'video' && !post.tag && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-white text-[10px] font-display font-bold uppercase">
                  <Film size={10} className="text-[var(--color-brand-cyan)]" />
                  Video
                </span>
              )}
              {post.tag && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--color-brand-lime)]/95 text-[#041B1F] text-[10px] font-display font-bold uppercase tracking-wider">
                  {post.tag}
                </span>
              )}
            </div>
          </div>

          {/* Inner Carousel Arrows */}
          {hasCarousel && (
            <>
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Placa anterior"
                className="swiper-no-swiping absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/65 hover:bg-[var(--color-brand-cyan)] text-white hover:text-[#041B1F] border border-white/20 flex items-center justify-center transition-colors cursor-pointer z-10"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Placa siguiente"
                className="swiper-no-swiping absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/65 hover:bg-[var(--color-brand-cyan)] text-white hover:text-[#041B1F] border border-white/20 flex items-center justify-center transition-colors cursor-pointer z-10"
              >
                <ChevronRight size={16} />
              </button>

              {/* Dots */}
              <div className="swiper-no-swiping absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 bg-black/55 px-2.5 py-1 rounded-full backdrop-blur-sm">
                {mediaList.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onInteract?.();
                      setSlideIdx(i);
                    }}
                    aria-label={`Slide ${i + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === slideIdx
                        ? 'w-4 bg-[var(--color-brand-cyan)]'
                        : 'w-1.5 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Content */}
        <div className="p-5">
          {post.date && (
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-white/45 mb-2">
              <Calendar size={11} className="text-[var(--color-brand-cyan)]" />
              <span>{post.date}</span>
            </div>
          )}
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <h3 className="text-base md:text-lg font-display font-bold text-white leading-snug mb-2 group-hover:text-[var(--color-brand-cyan)] transition-colors line-clamp-2">
              {post.title}
            </h3>
          </a>
          <p className="text-xs md:text-sm text-white/70 font-sans leading-relaxed line-clamp-2">
            {post.caption}
          </p>
        </div>
      </div>

      {/* Footer Link */}
      <a
        href={targetUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs font-display font-bold uppercase tracking-wider text-white/75 hover:text-[var(--color-brand-cyan)] transition-colors"
      >
        <span>Ver publicación</span>
        <ArrowUpRight
          size={15}
          className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </a>
    </div>
  );
};

const SocialLinkedinCard = ({ item, onInteract }) => (
  <div
    className="olivia-card overflow-hidden flex flex-col justify-between h-full"
    onTouchStart={() => onInteract?.()}
  >
    <div className="px-5 py-3.5 bg-[#041B1F]/90 border-b border-white/10 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-display font-bold uppercase tracking-wider bg-[#074F57]/60 border border-[var(--color-brand-cyan)]/40 text-[var(--color-brand-cyan)]">
        <Linkedin size={11} />
        <span>LinkedIn</span>
      </span>
      <span className="text-xs font-display font-medium text-white/70 truncate">
        {item.title || 'Grupo Consultio'}
      </span>
    </div>

    <div className="flex-1 bg-white min-h-[430px]">
      <iframe
        src={item.embedUrl}
        title={item.title || 'Publicación de LinkedIn'}
        className="w-full h-full min-h-[430px] border-0 swiper-no-swiping"
        loading="lazy"
        allowFullScreen
      />
    </div>
  </div>
);

const SocialFeed = () => {
  const [posts, setPosts] = useState([]);
  const [linkedinEmbeds, setLinkedinEmbeds] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'instagram' | 'linkedin'
  const [loading, setLoading] = useState(true);
  const swiperRef = useRef(null);
  const resumeTimerRef = useRef(null);

  const pauseCarouselOnInteract = () => {
    try {
      swiperRef.current?.autoplay?.stop();
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      // Reanudar automáticamente tras 12s sin interacción para que no quede congelado para siempre
      resumeTimerRef.current = setTimeout(() => {
        try {
          swiperRef.current?.autoplay?.start();
        } catch {
          // ignore
        }
      }, 12000);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    Promise.all([
      fetch('/api/instagram/feed')
        .then((r) => (r.ok ? r.json() : { configured: false, posts: [] }))
        .catch(() => ({ configured: false, posts: [] })),
      fetchLinkedinEmbeds().catch(() => [])
    ])
      .then(([igRes, liList]) => {
        if (!mounted) return;
        const liveIgPosts = igRes?.configured && Array.isArray(igRes.posts) ? igRes.posts : [];
        setPosts(liveIgPosts.length > 0 ? liveIgPosts : INITIAL_SOCIAL_POSTS);
        setLinkedinEmbeds(Array.isArray(liList) ? liList : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const hasLinkedin = linkedinEmbeds.length > 0;

  const combinedItems = (() => {
    if (filter === 'instagram') return posts.map((p) => ({ kind: 'post', data: p }));
    if (filter === 'linkedin') return linkedinEmbeds.map((l) => ({ kind: 'linkedin', data: l }));

    return [
      ...linkedinEmbeds.map((l) => ({ kind: 'linkedin', data: l, createdAt: l.createdAt || '' })),
      ...posts.map((p) => ({ kind: 'post', data: p, createdAt: p.createdAt || '' }))
    ].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  })();

  if (!loading && combinedItems.length === 0) return null;

  return (
    <section id="redes" className="py-16 md:py-24 bg-brand-bg relative overflow-hidden">
      <div className="container mx-auto px-6 md:px-12 relative z-10">
        {/* Header */}
        <div className="mb-8 md:mb-10 border-b border-white/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="olivia-tag mb-4">
              <span className="w-2 h-2 rounded-full bg-[var(--color-brand-lime)] shadow-[0_0_8px_#BEFF0A]" />
              <span>ACTUALIDAD & REDES //</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-white">
              Lo último en <span className="text-gradient">nuestras redes</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-full border border-white/15 bg-white/5 hover:border-[var(--color-brand-cyan)] hover:text-[var(--color-brand-cyan)] text-white/85 text-xs font-display font-bold uppercase tracking-wider transition-all duration-300 flex items-center gap-2"
            >
              <Instagram size={14} />
              <span>@grupoconsultio</span>
            </a>
            <a
              href={LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-full border border-white/15 bg-white/5 hover:border-[var(--color-brand-cyan)] hover:text-[var(--color-brand-cyan)] text-white/85 text-xs font-display font-bold uppercase tracking-wider transition-all duration-300 flex items-center gap-2"
            >
              <Linkedin size={14} />
              <span>LinkedIn</span>
            </a>

            {/* Controles del carrusel */}
            <div className="flex items-center gap-2 ml-1">
              <button
                id="swiper-prev-social"
                aria-label="Publicación anterior"
                className="w-10 h-10 rounded-full border border-white/15 bg-white/5 hover:bg-[var(--color-brand-cyan)] hover:text-[#041B1F] hover:border-[var(--color-brand-cyan)] transition-all flex items-center justify-center text-white cursor-pointer"
              >
                ←
              </button>
              <button
                id="swiper-next-social"
                aria-label="Publicación siguiente"
                className="w-10 h-10 rounded-full border border-white/15 bg-white/5 hover:bg-[var(--color-brand-cyan)] hover:text-[#041B1F] hover:border-[var(--color-brand-cyan)] transition-all flex items-center justify-center text-white cursor-pointer"
              >
                →
              </button>
            </div>
          </div>
        </div>

        {/* Filter Pills (solo si hay embeds de LinkedIn cargados) */}
        {hasLinkedin && (
          <div className="flex flex-wrap items-center gap-2 mb-8">
            {[
              { key: 'all', label: 'Todas' },
              { key: 'instagram', label: 'Instagram' },
              { key: 'linkedin', label: 'LinkedIn' }
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-5 py-2 rounded-full text-xs font-display font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer ${
                  filter === tab.key
                    ? 'bg-[var(--color-brand-cyan)] text-[#041B1F] shadow-[0_2px_15px_rgba(40,230,255,0.28)]'
                    : 'bg-white/5 text-white/60 hover:text-white border border-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Carrusel horizontal en una sola fila */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            {[1, 2, 3].map((n) => (
              <div key={n} className="olivia-card h-[480px] animate-pulse bg-[#072B30]/40" />
            ))}
          </div>
        ) : (
          <Swiper
            onSwiper={(swiper) => {
              swiperRef.current = swiper;
            }}
            modules={[Autoplay, Pagination, Navigation, EffectCoverflow]}
            effect="coverflow"
            centeredSlides={true}
            grabCursor={true}
            coverflowEffect={{
              rotate: 18,
              stretch: -24,
              depth: 140,
              modifier: 1,
              slideShadows: false
            }}
            speed={850}
            loop={combinedItems.length >= 4}
            navigation={{
              prevEl: '#swiper-prev-social',
              nextEl: '#swiper-next-social'
            }}
            spaceBetween={32}
            slidesPerView={1}
            pagination={{ clickable: true }}
            autoplay={{
              delay: 2800,
              disableOnInteraction: false,
              pauseOnMouseEnter: true
            }}
            breakpoints={{
              640: { slidesPerView: 2, spaceBetween: 32 },
              1024: { slidesPerView: 3, spaceBetween: 44 }
            }}
            className="pb-14 pt-4 flex items-stretch !overflow-hidden"
          >
            {combinedItems.map((item) => (
              <SwiperSlide key={item.data.id} style={{ height: 'auto' }}>
                {item.kind === 'linkedin' ? (
                  <SocialLinkedinCard item={item.data} onInteract={pauseCarouselOnInteract} />
                ) : (
                  <SocialPostCard post={item.data} onInteract={pauseCarouselOnInteract} />
                )}
              </SwiperSlide>
            ))}
          </Swiper>
        )}
      </div>
    </section>
  );
};

export default SocialFeed;
