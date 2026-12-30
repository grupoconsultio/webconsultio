import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Instagram, Linkedin, Calendar } from 'lucide-react';
import {
  fetchSocialPosts,
  INITIAL_SOCIAL_POSTS,
  INSTAGRAM_URL,
  LINKEDIN_URL
} from '../services/socialPostsService';

const SocialFeed = () => {
  const [posts, setPosts] = useState(INITIAL_SOCIAL_POSTS);
  const [filter, setFilter] = useState('all'); // 'all' | 'instagram' | 'linkedin'

  useEffect(() => {
    let mounted = true;
    fetchSocialPosts().then((list) => {
      if (mounted && list) {
        setPosts(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const filteredPosts = posts.filter((post) => {
    if (filter === 'all') return true;
    return (post.platform || '').toLowerCase() === filter;
  });

  if (posts.length === 0) return null;

  return (
    <section id="redes" className="py-16 md:py-24 bg-brand-bg relative overflow-hidden">
      <div className="container mx-auto px-6 md:px-12 relative z-10">
        {/* Header */}
        <div className="mb-10 md:mb-12 border-b border-white/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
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
          </div>
        </div>

        {/* Filter Pills */}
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

        {/* Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {filteredPosts.slice(0, 6).map((post, idx) => {
            const isIg = (post.platform || '').toLowerCase() === 'instagram';
            const PlatformIcon = isIg ? Instagram : Linkedin;
            const targetUrl = post.postUrl || (isIg ? INSTAGRAM_URL : LINKEDIN_URL);

            return (
              <motion.a
                key={post.id}
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="olivia-card overflow-hidden flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  {/* Cover Image */}
                  <div className="relative h-48 w-full overflow-hidden bg-[#041B1F] border-b border-white/10">
                    {post.imageUrl ? (
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-85 group-hover:opacity-100"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#074F57] via-[#04282D] to-[#041B1F] flex items-center justify-center">
                        <img
                          src="/brand/isologo-cyan-lime.png"
                          alt="Consultio"
                          className="w-16 h-16 opacity-60 object-contain"
                        />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#041B1F]/90 via-transparent to-transparent pointer-events-none" />

                    {/* Top badges */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-display font-bold uppercase tracking-wider backdrop-blur-md border ${
                          isIg
                            ? 'bg-black/60 border-white/20 text-white'
                            : 'bg-[#041B1F]/80 border-[var(--color-brand-cyan)]/40 text-[var(--color-brand-cyan)]'
                        }`}
                      >
                        <PlatformIcon size={11} />
                        <span>{isIg ? 'Instagram' : 'LinkedIn'}</span>
                      </span>

                      {post.tag && (
                        <span className="px-2.5 py-1 rounded-full bg-[var(--color-brand-lime)]/90 text-[#041B1F] text-[10px] font-display font-bold uppercase tracking-wider">
                          {post.tag}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    {post.date && (
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-white/45 mb-2.5">
                        <Calendar size={11} className="text-[var(--color-brand-cyan)]" />
                        <span>{post.date}</span>
                      </div>
                    )}
                    <h3 className="text-lg font-display font-bold text-white leading-snug mb-2.5 group-hover:text-[var(--color-brand-cyan)] transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-sm text-white/70 font-sans leading-relaxed line-clamp-3">
                      {post.caption}
                    </p>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between text-xs font-display font-bold uppercase tracking-wider text-white/75 group-hover:text-[var(--color-brand-cyan)] transition-colors">
                  <span>Ver publicación</span>
                  <ArrowUpRight
                    size={15}
                    className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </div>
              </motion.a>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default SocialFeed;
