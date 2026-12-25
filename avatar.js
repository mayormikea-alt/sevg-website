// Member page: profile picture
document.getElementById('member-tag').closest('.max-w-3xl').children[0].insertAdjacentHTML('afterend', `
<div class="glass-card rounded-2xl p-6 flex items-center gap-4">
  <img id="avatar" alt="Your profile picture" class="w-24 h-24 rounded-full object-cover bg-purple-950 border-2 border-purple-500">
  <div><label for="avatar-file" class="inline-block px-4 py-2 rounded-lg bg-purple-600 text-white cursor-pointer">Change picture</label>
  <input id="avatar-file" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only">
  <p id="avatar-msg" role="status" class="text-xs text-purple-300 mt-2">JPG, PNG or WebP, up to 2 MB.</p></div>
</div>`);
const avatarMsg = t => document.getElementById('avatar-msg').textContent = t;
getProfile().then(p => { if (p?.avatar_url) document.getElementById('avatar').src = p.avatar_url; });
document.getElementById('avatar-file').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  if (file.size > 2097152) return avatarMsg('That picture is over 2 MB. Choose a smaller one.');
  avatarMsg('Uploading...');
  const p = await getProfile();
  const path = `${p.id}/avatar`;
  const bucket = sb.storage.from('avatars');
  const up = await bucket.upload(path, file, { upsert: true, contentType: file.type });
  if (up.error) return avatarMsg(up.error.message);
  const url = `${bucket.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  const { error } = await sb.rpc('set_avatar', { url });
  if (error) return avatarMsg(error.message);
  document.getElementById('avatar').src = url; avatarMsg('Picture saved.');
};
