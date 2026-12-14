import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Download,
  FileText,
  Calendar,
  BookOpen,
  Search,
  CheckCircle2,
  Eye,
  X,
  BarChart3,
  Sparkles
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchPublicInformes, INITIAL_INFORMES } from '../services/informesService';
import { trackResourceDownload } from '../services/analyticsService';

const Informes = () => {
  const [informes, setInformes] = useState(INITIAL_INFORMES);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [downloadedId, setDownloadedId] = useState(null);
  const [previewReport, setPreviewReport] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    let mounted = true;
    fetchPublicInformes()
      .then((list) => {
        if (mounted && list && list.length > 0) {
          setInformes(list);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const categories = ['Todos', ...Array.from(new Set(informes.map((r) => r.category).filter(Boolean)))];

  const filteredInformes = informes.filter((report) => {
    const matchesCategory = selectedCategory === 'Todos' || report.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (report.title || '').toLowerCase().includes(q) ||
      (report.subtitle || '').toLowerCase().includes(q) ||
      (report.description || '').toLowerCase().includes(q) ||
      (report.sampleInfo || '').toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const handleDownload = async (report) => {
    trackResourceDownload(report, 'download');
    setDownloadedId(report.id);
    setTimeout(() => setDownloadedId(null), 2800);

    try {
      const link = document.createElement('a');
      link.href = report.fileUrl;
      link.download = report.downloadName || `${report.title}.pdf`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.open(report.fileUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePreview = (report) => {
    trackResourceDownload(report, 'preview');
    setPreviewReport(report);
  };

  return (
    <div className="min-h-screen bg-brand-bg pt-28 pb-24 relative overflow-hidden">
      <div className="container mx-auto px-6 md:px-12 relative z-10">
        {/* Header */}
        <div className="mb-12 border-b border-white/10 pb-10">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-white/50 hover:text-[var(--color-brand-cyan)] transition-colors text-xs font-display font-bold uppercase tracking-wider mb-8"
          >
            <ArrowLeft size={16} /> Volver al Inicio
          </Link>

          <div className="olivia-tag mb-4">
            <span className="w-2 h-2 rounded-full bg-[var(--color-brand-lime)] shadow-[0_0_8px_#BEFF0A]" />
            <span>PUBLICACIONES & ESTUDIOS //</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight text-white mb-4">
                Informes de <span className="text-gradient">Investigación</span>
              </h1>
              <p className="text-white/75 max-w-2xl font-sans text-base md:text-lg leading-relaxed">
                Accedé y descargá gratuitamente nuestros estudios de opinión pública, auditorías metodológicas y análisis de coyuntura elaborados por el equipo de Grupo Consultio.
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono text-[var(--color-brand-secondary)] bg-[#072B30]/70 border border-white/10 px-4 py-3 rounded-2xl self-start lg:self-end">
              <BarChart3 size={16} className="text-[var(--color-brand-cyan)]" />
              <span>
                <strong className="text-white font-display text-sm">{informes.length}</strong>{' '}
                {informes.length === 1 ? 'informe disponible' : 'informes disponibles'}
              </span>
            </div>
          </div>

          {/* Barra de búsqueda y filtros */}
          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-5 py-2 rounded-full text-xs font-display font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[var(--color-brand-cyan)] text-[#041B1F] shadow-[0_2px_15px_rgba(40,230,255,0.3)]'
                      : 'bg-white/5 text-white/60 hover:text-white border border-white/10'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar informe o tema..."
                className="w-full bg-[#072B30]/70 border border-white/10 rounded-full pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[var(--color-brand-cyan)] transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Lista de Informes */}
        {loading && informes.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2].map((n) => (
              <div key={n} className="olivia-card p-8 h-80 animate-pulse bg-[#072B30]/40" />
            ))}
          </div>
        ) : filteredInformes.length === 0 ? (
          <div className="olivia-card p-12 text-center">
            <FileText size={40} className="mx-auto text-white/30 mb-4" />
            <h3 className="text-xl font-display font-bold text-white mb-2">No se encontraron informes</h3>
            <p className="text-sm text-white/60 font-sans">
              Probá limpiando los filtros o buscando con otro término.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {filteredInformes.map((report, index) => {
              const isDownloaded = downloadedId === report.id;
              return (
                <motion.article
                  key={report.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                  className="olivia-card p-7 md:p-9 flex flex-col justify-between relative overflow-hidden group"
                >
                  {/* Top accent bar */}
                  <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[var(--color-brand-cyan)] via-[var(--color-brand-lime)] to-transparent opacity-60 group-hover:opacity-100 transition-opacity" />

                  <div>
                    {/* Meta Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-brand-cyan)]/10 border border-[var(--color-brand-cyan)]/30 text-[11px] font-display font-bold uppercase tracking-wider text-[var(--color-brand-cyan)]">
                          <Sparkles size={11} />
                          {report.category || 'Informe'}
                        </span>
                        {report.isFeatured && (
                          <span className="px-2.5 py-1 rounded-full bg-[var(--color-brand-lime)]/15 border border-[var(--color-brand-lime)]/40 text-[10px] font-display font-bold uppercase tracking-wider text-[var(--color-brand-lime)]">
                            Reciente
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs font-mono text-white/50">
                        {report.date && (
                          <span className="flex items-center gap-1.5">
                            <Calendar size={12} className="text-[var(--color-brand-cyan)]" />
                            {report.date}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Title & Subtitle */}
                    <h2 className="text-2xl md:text-3xl font-display font-bold text-white leading-tight mb-2 group-hover:text-[var(--color-brand-cyan)] transition-colors">
                      {report.title}
                    </h2>
                    {report.subtitle && (
                      <p className="text-sm md:text-base font-display font-medium text-[#F3EFF5]/85 mb-4">
                        {report.subtitle}
                      </p>
                    )}

                    {/* Description */}
                    <p className="text-sm text-white/70 font-sans leading-relaxed mb-6">
                      {report.description}
                    </p>

                    {/* Technical Info Box */}
                    <div className="p-4 rounded-2xl bg-[#041B1F]/70 border border-white/10 mb-6 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-white/80 font-sans">
                        <BookOpen size={14} className="text-[var(--color-brand-cyan)] flex-shrink-0" />
                        <span>{report.sampleInfo || 'Documento técnico en formato PDF'}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-white/50">
                        {report.pages && <span>{report.pages} págs.</span>}
                        {report.fileSize && <span>• {report.fileSize}</span>}
                        <span className="px-2 py-0.5 rounded bg-white/5 text-white/70 uppercase">PDF</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-4 border-t border-white/10">
                    <button
                      onClick={() => handleDownload(report)}
                      className={`flex-1 py-3.5 px-6 rounded-full font-display font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer ${
                        isDownloaded
                          ? 'bg-[var(--color-brand-lime)] text-[#041B1F] shadow-[0_0_25px_rgba(190,255,10,0.35)]'
                          : 'bg-white text-[#041B1F] hover:bg-[var(--color-brand-cyan)] shadow-[0_4px_20px_rgba(40,230,255,0.2)]'
                      }`}
                    >
                      {isDownloaded ? (
                        <>
                          <CheckCircle2 size={16} />
                          <span>Descarga Iniciada</span>
                        </>
                      ) : (
                        <>
                          <Download size={16} />
                          <span>Descargar Informe</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => handlePreview(report)}
                      className="btn-secondary py-3.5 px-6 text-xs justify-center cursor-pointer"
                    >
                      <Eye size={15} />
                      <span>Vista Previa</span>
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Bottom Callout */}
        <div className="mt-16 olivia-card p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <span className="text-[11px] font-display font-bold uppercase tracking-[0.2em] text-[var(--color-brand-cyan)] block mb-2">
              ESTUDIOS A MEDIDA //
            </span>
            <h3 className="text-xl md:text-2xl font-display font-bold text-white mb-2">
              ¿Necesitás un estudio específico para tu ciudad u organización?
            </h3>
            <p className="text-sm text-white/70 font-sans max-w-2xl">
              Diseñamos encuestas de opinión pública, diagnósticos territoriales y tableros interactivos adaptados a tus objetivos.
            </p>
          </div>
          <Link to="/#contact" className="btn-cyan flex-shrink-0">
            Solicitar Estudio
          </Link>
        </div>
      </div>

      {/* Modal Vista Previa PDF */}
      <AnimatePresence>
        {previewReport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-5xl h-[88vh] bg-[#072B30] border border-white/15 rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-6 py-4 bg-[#041B1F] border-b border-white/10 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-white text-sm md:text-base truncate">
                    {previewReport.title}
                  </h4>
                  <p className="text-xs text-white/50 truncate">{previewReport.sampleInfo}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleDownload(previewReport)}
                    className="px-4 py-2 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 hover:bg-[var(--color-brand-lime)] transition-colors cursor-pointer"
                  >
                    <Download size={14} />
                    <span className="hidden sm:inline">Descargar PDF</span>
                  </button>
                  <button
                    onClick={() => setPreviewReport(null)}
                    className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition-colors cursor-pointer"
                    aria-label="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-white">
                <iframe
                  src={`${previewReport.fileUrl}#toolbar=1&navpanes=0`}
                  title={previewReport.title}
                  className="w-full h-full border-0"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Informes;

