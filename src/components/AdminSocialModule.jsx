import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  ExternalLink,
  Instagram,
  Linkedin,
  Upload,
  Loader2,
  Share2,
  Pencil,
  X,
  ChevronLeft,
  ChevronRight,
  Film,
  Images
} from 'lucide-react';
import {
  fetchSocialPosts,
  createSocialPost,
  updateSocialPost,
  deleteSocialPost,
  uploadSocialMedia,
  normalizePostMedia,
  INSTAGRAM_URL,
  LINKEDIN_URL
} from '../services/socialPostsService';

const EMPTY_FORM = {
  platform: 'instagram',
  title: '',
  caption: '',
  postUrl: '',
  date: '',
  tag: ''
};

const AdminSocialModule = () => {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Lista de slides del carrusel (pueden ser ya subidos { url, type } o nuevos { file, previewUrl, type })
  const [mediaItems, setMediaItems] = useState([]);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const list = await fetchSocialPosts();
      setPosts(list || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setMediaItems([]);
    setForm({
      ...EMPTY_FORM,
      date: new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
    });
    setShowModal(true);
  };

  const openEdit = (post) => {
    setEditingId(post.id);
    const existingMedia = normalizePostMedia(post).map((m) => ({
      url: m.url,
      type: m.type || 'image',
      isExisting: true
    }));
    setMediaItems(existingMedia);
    setForm({
      platform: post.platform || 'instagram',
      title: post.title || '',
      caption: post.caption || '',
      postUrl: post.postUrl || '',
      date: post.date || '',
      tag: post.tag || ''
    });
    setShowModal(true);
  };

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newItems = files.map((file) => {
      const isVideo =
        (file.type || '').startsWith('video/') ||
        /\.(mp4|webm|mov|m4v)$/i.test(file.name || '');
      return {
        file,
        previewUrl: URL.createObjectURL(file),
        type: isVideo ? 'video' : 'image',
        name: file.name,
        isExisting: false
      };
    });

    setMediaItems((prev) => [...prev, ...newItems]);
    e.target.value = '';
  };

  const removeMediaItem = (index) => {
    setMediaItems((prev) => prev.filter((_, i) => i !== index));
  };

  const moveMediaItem = (index, direction) => {
    setMediaItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.caption.trim()) return;

    setSaving(true);
    try {
      const uploadedMedia = [];
      for (const item of mediaItems) {
        if (item.isExisting && item.url) {
          uploadedMedia.push({ url: item.url, type: item.type || 'image' });
        } else if (item.file) {
          const uploaded = await uploadSocialMedia(item.file);
          if (uploaded && uploaded.url) {
            uploadedMedia.push(uploaded);
          }
        }
      }

      if (uploadedMedia.length === 0) {
        uploadedMedia.push({ url: '/brand/fondo-1.png', type: 'image' });
      }

      const firstImage = uploadedMedia.find((m) => m.type === 'image');

      const payload = {
        platform: form.platform,
        title: form.title.trim(),
        caption: form.caption.trim(),
        postUrl:
          form.postUrl.trim() ||
          (form.platform === 'instagram' ? INSTAGRAM_URL : LINKEDIN_URL),
        media: uploadedMedia,
        imageUrl: firstImage ? firstImage.url : uploadedMedia[0].url,
        date: form.date.trim() || 'Reciente',
        tag: form.tag.trim()
      };

      if (editingId) {
        await updateSocialPost(editingId, payload);
      } else {
        await createSocialPost(payload);
      }

      setShowModal(false);
      await loadPosts();
    } catch (err) {
      alert('Error guardando publicación: ' + (err?.message || 'Error desconocido'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`¿Eliminar la publicación "${title}" de la web?`)) return;
    await deleteSocialPost(id);
    await loadPosts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#072B30]/60 border border-white/10 rounded-2xl p-5">
        <div>
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
            <Share2 size={18} className="text-[var(--color-brand-cyan)]" />
            Publicaciones en Redes Sociales
          </h3>
          <p className="text-xs text-white/60 mt-1">
            Cargá posteos simples, carruseles de varias placas o videos de Instagram y LinkedIn para mostrarlos en la web principal.
          </p>
        </div>

        <button
          onClick={openAdd}
          className="px-5 py-2.5 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 hover:bg-[var(--color-brand-lime)] transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus size={15} />
          <span>Agregar Publicación</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-white/50 text-sm">Cargando publicaciones...</div>
      ) : posts.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#072B30]/50 border border-white/10 text-center">
          <p className="text-sm text-white/60">No hay publicaciones cargadas todavía.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {posts.map((post) => {
            const isIg = (post.platform || '').toLowerCase() === 'instagram';
            const Icon = isIg ? Instagram : Linkedin;
            const mediaList = normalizePostMedia(post);
            const cover = mediaList[0];

            return (
              <div
                key={post.id}
                className="rounded-2xl bg-[#072B30]/70 border border-white/10 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-36 bg-[#041B1F] relative overflow-hidden border-b border-white/10">
                    {cover && cover.type === 'video' ? (
                      <video
                        src={cover.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover opacity-85"
                      />
                    ) : cover ? (
                      <img
                        src={cover.url}
                        alt={post.title}
                        className="w-full h-full object-cover opacity-85"
                      />
                    ) : null}

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-[10px] font-display font-bold uppercase text-white">
                          <Icon size={11} />
                          <span>{isIg ? 'Instagram' : 'LinkedIn'}</span>
                        </span>
                        {post.tag && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--color-brand-lime)] text-[#041B1F] text-[10px] font-display font-bold uppercase">
                            {post.tag}
                          </span>
                        )}
                      </div>

                      {mediaList.length > 1 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-mono text-[var(--color-brand-cyan)]">
                          <Images size={10} />
                          {mediaList.length}
                        </span>
                      ) : cover?.type === 'video' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-display font-bold uppercase text-[var(--color-brand-cyan)]">
                          <Film size={10} />
                          Video
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="p-4">
                    <span className="text-[11px] font-mono text-white/40 block mb-1">{post.date}</span>
                    <h4 className="text-sm font-display font-bold text-white mb-1.5">{post.title}</h4>
                    <p className="text-xs text-white/65 line-clamp-3">{post.caption}</p>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between">
                  <a
                    href={post.postUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[var(--color-brand-cyan)] hover:underline flex items-center gap-1"
                  >
                    <span>Ver post</span>
                    <ExternalLink size={12} />
                  </a>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(post)}
                      className="p-1.5 rounded-lg bg-white/5 text-white/70 hover:text-white cursor-pointer"
                      title="Editar"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => handleDelete(post.id, post.title)}
                      className="p-1.5 rounded-lg bg-white/5 text-white/70 hover:text-rose-400 cursor-pointer"
                      title="Eliminar"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Agregar / Editar */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-[#072B30] border border-white/15 rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-display font-bold text-white mb-1">
              {editingId ? 'Editar Publicación' : 'Agregar Publicación de Redes'}
            </h3>
            <p className="text-xs text-white/60 mb-5">
              Podés subir una imagen, un video o varias placas/videos juntos para armar un carrusel deslizable.
            </p>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Red Social</label>
                  <select
                    value={form.platform}
                    onChange={(e) => setForm({ ...form, platform: e.target.value })}
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="instagram">Instagram</option>
                    <option value="linkedin">LinkedIn</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Etiqueta (Opcional)</label>
                  <input
                    type="text"
                    value={form.tag}
                    onChange={(e) => setForm({ ...form, tag: e.target.value })}
                    placeholder="Ej: Nuevo Informe"
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ej: Nuevos datos sobre adopción de IA"
                  className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Texto / Copy *</label>
                <textarea
                  rows={3}
                  required
                  value={form.caption}
                  onChange={(e) => setForm({ ...form, caption: e.target.value })}
                  placeholder="Resumen o texto principal del posteo..."
                  className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Fecha</label>
                  <input
                    type="text"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    placeholder="Ej: Diciembre 2026"
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Enlace al Posteo</label>
                  <input
                    type="url"
                    value={form.postUrl}
                    onChange={(e) => setForm({ ...form, postUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              {/* Multimedia: Imágenes y Videos (Carrusel) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-display font-bold uppercase text-white/70">
                    Imágenes y/o Videos ({mediaItems.length} {mediaItems.length === 1 ? 'archivo' : 'archivos'})
                  </label>
                  {mediaItems.length > 1 && (
                    <span className="text-[11px] text-[var(--color-brand-cyan)] font-mono">
                      Modo Carrusel activado
                    </span>
                  )}
                </div>

                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-white/20 rounded-xl p-4 cursor-pointer hover:border-[var(--color-brand-cyan)] transition-colors bg-[#041B1F]/60">
                  <Upload size={16} className="text-[var(--color-brand-cyan)]" />
                  <span className="text-xs text-white/80 text-center">
                    Seleccionar una o varias imágenes / videos (MP4, WebM, JPG, PNG)
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    multiple
                    className="hidden"
                    onChange={handleFilesSelected}
                  />
                </label>

                {mediaItems.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 mt-3">
                    {mediaItems.map((item, idx) => {
                      const src = item.previewUrl || item.url;
                      return (
                        <div
                          key={idx}
                          className="relative group rounded-xl overflow-hidden bg-[#041B1F] border border-white/15 aspect-square"
                        >
                          {item.type === 'video' ? (
                            <video
                              src={src}
                              muted
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={src}
                              alt={`Slide ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          )}

                          {/* Número de orden y tipo */}
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                              {idx + 1}
                            </span>
                            {item.type === 'video' && (
                              <span className="p-0.5 rounded bg-black/75 text-[var(--color-brand-cyan)]">
                                <Film size={10} />
                              </span>
                            )}
                          </div>

                          {/* Botón eliminar */}
                          <button
                            type="button"
                            onClick={() => removeMediaItem(idx)}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-rose-600/90 text-white flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
                            title="Quitar"
                          >
                            <X size={11} />
                          </button>

                          {/* Flechas para reordenar */}
                          {mediaItems.length > 1 && (
                            <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveMediaItem(idx, -1)}
                                className="w-5 h-5 rounded bg-black/70 text-white flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                title="Mover a la izquierda"
                              >
                                <ChevronLeft size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === mediaItems.length - 1}
                                onClick={() => moveMediaItem(idx, 1)}
                                className="w-5 h-5 rounded bg-black/70 text-white flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                title="Mover a la derecha"
                              >
                                <ChevronRight size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-display font-bold uppercase text-white/60 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>{saving ? 'Subiendo y guardando...' : editingId ? 'Guardar Cambios' : 'Publicar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSocialModule;
