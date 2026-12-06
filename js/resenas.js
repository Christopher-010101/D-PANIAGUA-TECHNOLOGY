/* Reseñas generales: envío autenticado y moderación por administrador. */
(async () => {
  const list = document.querySelector('#reviewsList');
  const form = document.querySelector('#reviewForm');
  if (!list || !form) return;

  const db = window.DP?.db;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  async function loadReviews() {
    if (!db) {
      list.innerHTML = '<div class="empty">Las reseñas estarán disponibles cuando Supabase esté conectado.</div>';
      document.querySelector('#reviewAverage').textContent = '—';
      document.querySelector('#reviewCount').textContent = '0 reseñas';
      return;
    }
    const { data, error } = await db.rpc('listar_resenas_publicas', { p_id_producto: null });
    if (error) {
      console.error('Error cargando reseñas:', error);
      list.innerHTML = `<div class="empty">No se pudieron cargar las reseñas: ${esc(error.message)}</div>`;
      return;
    }
    const rows = data || [];
    list.innerHTML = rows.length ? rows.map(r => `
      <article class="review-card">
        <header><div><b>${esc(r.nombre_autor)}</b><div class="stars">${'★'.repeat(r.calificacion)}${'☆'.repeat(5-r.calificacion)}</div></div>
        <span class="review-date">${new Date(r.fecha_publicacion).toLocaleDateString('es-DO')}</span></header>
        <p>${esc(r.comentario)}</p>${r.compra_verificada ? '<span class="small">Compra verificada</span>' : ''}
      </article>`).join('') : '<div class="empty">Todavía no hay reseñas aprobadas.</div>';
    const ratings = rows.map((review) => Number(review.calificacion))
      .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
    const avg = ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : 0;
    document.querySelector('#reviewAverage').textContent = ratings.length ? `${avg.toFixed(1)}/5` : '—';
    document.querySelector('#reviewCount').textContent = `${rows.length} reseña(s)`;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!db) return window.DP.toast('No hay conexión con Supabase.');
    const body = form.elements.namedItem('body').value.trim();
    const rating = Number(form.elements.namedItem('rating').value);
    if (body.length < 10 || rating < 1 || rating > 5) return window.DP.toast('Selecciona una calificación y agrega al menos 10 caracteres.');
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError) return window.DP.toast(`No se pudo verificar tu sesión: ${authError.message}`);
    if (!user) {
      location.href = `login.html?next=${encodeURIComponent('resenas.html')}`;
      return;
    }
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    const { error } = await db.from('resenas').insert({
      usuario_id: user.id, calificacion: rating, comentario: body,
      esta_visible: true, compra_verificada: false
    });
    submit.disabled = false;
    if (error) {
      console.error('Error publicando reseña:', error);
      return window.DP.toast(`No se pudo enviar la reseña: ${error.message}`);
    }
    form.reset();
    await loadReviews();
    window.DP.toast('¡Tu reseña se publicó correctamente!');
  });

  await loadReviews();
})();
