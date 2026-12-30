import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Linkedin,
  Instagram,
  CheckCircle2,
  Code2,
  Loader2,
  ExternalLink,
  AlertCircle
} from 'lucide-react';
import {
  fetchLinkedinEmbeds,
  createLinkedinEmbed,
  deleteLinkedinEmbed,
  extractLinkedinEmbedUrl
} from '../services/linkedinEmbedsService';

const AdminSocialModule = () => {
  const [embeds, setEmbeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [igStatus, setIgStatus] = useState({ checked: false, configured: false, count: 0 });

  const [title, setTitle] = useState('');
  const [rawInput, setRawInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const parsedPreviewUrl = extractLinkedinEmbedUrl(rawInput);

  const loadData = async () => {
    setLoading(true);
    try {
      const [liList, igRes] = await Promise.all([
        fetchLinkedinEmbeds(),
        fetch('/api/instagram/feed')
          .then((r) => (r.ok ? r.json() : { configured: false, posts: [] }))
          .catch(() => ({ configured: false, posts: [] }))
      ]);
      setEmbeds(liList || []);
      setIgStatus({
        checked: true,
        configured: Boolean(igRes?.configured),
        count: Array.isArray(igRes?.posts) ? igRes.posts.length : 0
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const validUrl = extractLinkedinEmbedUrl(rawInput);
    if (!validUrl) {
      setErrorMsg(
        'No pudimos detectar un enlace válido de LinkedIn. Pegá el código <iframe> completo (desde "··· → Insertar esta publicación") o el link del posteo.'
      );
      return;
    }

    setSaving(true);
    try {
      await createLinkedinEmbed({ title, embedUrl: validUrl });
      setTitle('');
      setRawInput('');
      await loadData();
    } catch (err) {
      setErrorMsg('Error al guardar: ' + (err?.message || 'Error desconocido'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, itemTitle) => {
    if (!window.confirm(`¿Quitar la publicación "${itemTitle}" de la web?`)) return;
    await deleteLinkedinEmbed(id);
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Banner de Estado: Instagram Automático vs LinkedIn Manual */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-emerald-500/30 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 flex-shrink-0">
            <Instagram size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-display font-bold text-white">Instagram (@grupoconsultio)</h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase">
                <CheckCircle2 size={10} /> Automático
              </span>
            </div>
            <p className="text-xs text-white/65 mt-1">
              {igStatus.checked
                ? igStatus.configured
                  ? `Conectado a la API oficial de Meta. Mostrando ${igStatus.count} publicaciones en vivo (fotos, carruseles y reels).`
                  : 'Listo para conectarse vía API de Meta en el servidor (IG_ACCESS_TOKEN).'
                : 'Verificando conexión con Instagram...'}
            </p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-[var(--color-brand-cyan)]/30 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-brand-cyan)]/15 border border-[var(--color-brand-cyan)]/30 flex items-center justify-center text-[var(--color-brand-cyan)] flex-shrink-0">
            <Linkedin size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-display font-bold text-white">LinkedIn (Grupo Consultio)</h3>
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-brand-cyan)]/15 text-[var(--color-brand-cyan)] text-[10px] font-bold uppercase">
                Embed Oficial
              </span>
            </div>
            <p className="text-xs text-white/65 mt-1">
              Pegá acá el código <code className="text-[var(--color-brand-cyan)]">&lt;iframe&gt;</code> de cualquier publicación (en LinkedIn: <strong>··· → Insertar esta publicación</strong>).
            </p>
          </div>
        </div>
      </div>

      {/* Formulario para agregar Embed de LinkedIn */}
      <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
        <h3 className="text-base font-display font-bold text-white flex items-center gap-2 mb-4">
          <Code2 size={18} className="text-[var(--color-brand-cyan)]" />
          Agregar Publicación de LinkedIn
        </h3>

        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1.5">
              Referencia / Título (Opcional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Lanzamiento Informe IA Argentina"
              className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[var(--color-brand-cyan)]"
            />
          </div>

          <div>
            <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1.5">
              Código &lt;iframe&gt; o URL de LinkedIn *
            </label>
            <textarea
              rows={3}
              required
              value={rawInput}
              onChange={(e) => {
                setRawInput(e.target.value);
                setErrorMsg('');
              }}
              placeholder='<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:share:..." height="500" width="504" frameborder="0" allowfullscreen="" title="Publicación integrada"></iframe>'
              className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-4 py-3 text-xs font-mono text-white placeholder:text-white/30 focus:outline-none focus:border-[var(--color-brand-cyan)] resize-none"
            />
            {parsedPreviewUrl && (
              <p className="text-[11px] text-emerald-400 mt-1.5 flex items-center gap-1.5 font-mono">
                <CheckCircle2 size={12} />
                Embed detectado: {parsedPreviewUrl}
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:bg-[var(--color-brand-lime)] transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              <span>{saving ? 'Guardando...' : 'Publicar en la Web'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Lista de Embeds de LinkedIn activos */}
      <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
        <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white mb-4">
          Publicaciones de LinkedIn Activas ({embeds.length})
        </h3>

        {loading ? (
          <p className="text-xs text-white/50 py-6 text-center">Cargando publicaciones...</p>
        ) : embeds.length === 0 ? (
          <p className="text-xs text-white/50 py-6 text-center">
            Todavía no agregaste embeds de LinkedIn. Pegá uno arriba para mostrarlo junto a tu feed automático de Instagram.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {embeds.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[#041B1F] border border-white/15 overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Linkedin size={14} className="text-[var(--color-brand-cyan)] flex-shrink-0" />
                    <span className="text-xs font-display font-bold text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <a
                      href={item.embedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg text-white/60 hover:text-[var(--color-brand-cyan)]"
                      title="Abrir embed"
                    >
                      <ExternalLink size={13} />
                    </a>
                    <button
                      onClick={() => handleDelete(item.id, item.title)}
                      className="p-1.5 rounded-lg text-white/60 hover:text-rose-400 cursor-pointer"
                      title="Eliminar"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="bg-white h-80 w-full overflow-hidden">
                  <iframe
                    src={item.embedUrl}
                    title={item.title}
                    className="w-full h-full border-0"
                    loading="lazy"
                    allowFullScreen
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSocialModule;
