// Member portal: avatar upload to Supabase Storage + profiles.avatar_url sync
(function initAvatarUploader() {
  const host = document.querySelector('.max-w-3xl');
  if (!host || document.getElementById('avatar-panel')) return;

  // Inject subtle styles matching the SΞVG purple glassmorphic theme
  if (!document.getElementById('sevg-avatar-styles')) {
    const style = document.createElement('style');
    style.id = 'sevg-avatar-styles';
    style.textContent = `
      .sevg-avatar-ring {
        width: 5.5rem;
        height: 5.5rem;
        border-radius: 9999px;
        padding: 2px;
        background: linear-gradient(135deg, #7e22ce, #e879f9, #d8b4fe);
        box-shadow: 0 0 22px rgba(168, 85, 247, 0.35);
        flex-shrink: 0;
      }
      .sevg-avatar-img {
        width: 100%;
        height: 100%;
        border-radius: 9999px;
        object-fit: cover;
        background: #0b0314;
        display: block;
      }
      .sevg-avatar-fallback {
        width: 100%;
        height: 100%;
        border-radius: 9999px;
        background: #0b0314;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 1.5rem;
        letter-spacing: 0.12em;
        color: #e9d5ff;
      }
    `;
    document.head.appendChild(style);
  }

  // Insert avatar upload panel right after the stats card
  const statsCard = host.querySelector('.glass-card');
  const panel = document.createElement('section');
  panel.id = 'avatar-panel';
  panel.className = 'glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-5';
  panel.innerHTML = `
    <div id="avatar-preview" class="sevg-avatar-ring" aria-label="Avatar preview">
      <div class="sevg-avatar-fallback">SΞVG</div>
    </div>
    <div class="flex-1 space-y-2 text-center sm:text-left">
      <h2 class="font-display font-bold uppercase tracking-widest text-sm text-white">Avatar Photo</h2>
      <p class="text-xs text-purple-200/70">JPG, PNG, or WebP up to 2 MB. Syncs to your public roster card.</p>
      <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
        <label class="px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-widest bg-purple-700/60 border border-purple-400/50 text-white hover:bg-purple-600 cursor-pointer transition-colors">
          Choose Image
          <input id="avatar-file" type="file" accept="image/jpeg,image/png,image/webp" class="hidden" />
        </label>
        <button id="avatar-save-btn" type="button" class="px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-widest bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white disabled:opacity-40" disabled>
          Upload Avatar
        </button>
      </div>
      <div id="avatar-status" role="status" class="text-xs text-fuchsia-300 min-h-[1.1rem]"></div>
    </div>
  `;

  if (statsCard && statsCard.nextSibling) {
    host.insertBefore(panel, statsCard.nextSibling);
  } else {
    host.appendChild(panel);
  }

  const fileInput = document.getElementById('avatar-file');
  const saveBtn = document.getElementById('avatar-save-btn');
  const statusEl = document.getElementById('avatar-status');
  const previewEl = document.getElementById('avatar-preview');
  let selectedFile = null;

  function renderPreview(url, fallbackText) {
    const safeInitials = esc(fallbackText || 'SΞVG');
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = 'Member avatar';
      img.className = 'sevg-avatar-img';
      img.onerror = () => {
        previewEl.innerHTML = `<div class="sevg-avatar-fallback">${safeInitials}</div>`;
      };
      previewEl.replaceChildren(img);
    } else {
      previewEl.innerHTML = `<div class="sevg-avatar-fallback">${safeInitials}</div>`;
    }
  }

  async function syncCurrentAvatar() {
    try {
      const p = await getProfile();
      if (!p) return;
      const initials = Array.from(p.gamer_tag || 'SΞVG').slice(-2).join('').toUpperCase();
      renderPreview(p.avatar_url, initials);
    } catch (err) {
      console.error('Avatar sync failed:', err);
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    selectedFile = null;
    saveBtn.disabled = true;

    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      statusEl.textContent = 'Only JPG, PNG, or WebP images are allowed.';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      statusEl.textContent = 'File must be 2 MB or smaller.';
      return;
    }

    selectedFile = file;
    saveBtn.disabled = false;
    statusEl.textContent = `Selected: ${file.name}`;

    const reader = new FileReader();
    reader.onload = () => renderPreview(String(reader.result || ''), 'SΞVG');
    reader.readAsDataURL(file);
  });

  saveBtn.addEventListener('click', async () => {
    if (!selectedFile) return;
    saveBtn.disabled = true;
    statusEl.textContent = 'Uploading avatar...';

    try {
      const { data: { user }, error: userErr } = await sb.auth.getUser();
      if (userErr || !user) throw new Error('You must be signed in to upload an avatar.');

      const ext = selectedFile.type === 'image/png' ? 'png' : selectedFile.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${user.id}/avatar.${ext}`;

      const { error: uploadErr } = await sb.storage
        .from('avatars')
        .upload(path, selectedFile, { upsert: true, contentType: selectedFile.type });
      if (uploadErr) throw uploadErr;

      const { data: publicData } = sb.storage.from('avatars').getPublicUrl(path);
      const cacheBustedUrl = `${publicData.publicUrl}?t=${Date.now()}`;

      const { error: rpcErr } = await sb.rpc('set_avatar', { url: cacheBustedUrl });
      if (rpcErr) throw rpcErr;

      statusEl.textContent = 'Avatar updated and synced to your profile.';
      selectedFile = null;
      fileInput.value = '';
      await syncCurrentAvatar();
    } catch (err) {
      statusEl.textContent = err?.message || 'Could not upload avatar.';
      saveBtn.disabled = false;
    }
  });

  syncCurrentAvatar();
})();
