(() => {
  const button = $('updatesButton'), panel = $('updates');
  const check = $('updateCheck'), download = $('updateDownload'), folder = $('updateFolder');
  let timer, requestId = 0;
  async function tool(path, cmd) {
    if (!key) throw Error('请等待本机导播服务连接。');
    const response = await fetch('/api/' + path, {
      method: 'POST',
      headers: {'Content-Type':'application/json', 'X-Studio-Key':key},
      body: JSON.stringify({cmd})
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '请检查导播服务是否在线。');
    return data;
  }
  function render({version, latest, status, percent}) {
    const messages = {
      idle:'等待检查', checking:'正在检查 GitHub 正式版…',
      current:'当前已是最新正式版。',
      offline:'暂时无法检查更新。可继续使用当前版本，联网后再试。',
      available:'可下载新版本 ' + latest,
      downloading: percent < 100 ? '正在下载 ' + latest + ' · ' + percent + '%' : '正在校验 SHA-256 和压缩包…',
      ready:latest + ' 已通过校验，已保存到「更新包」文件夹。',
      failed:'下载或校验失败。请检查网络和磁盘空间，再次下载。'
    };
    const busy = ['idle','checking','downloading'].includes(status);
    const offered = ['available','failed'].includes(status);
    button.textContent = offered ? '下载 ' + latest : status === 'ready' ? '新版已下载' :
       status === 'downloading' ? '下载中 ' + percent + '%' : 'v' + version;
    button.classList.toggle('offered', offered || status === 'ready');
    button.title = messages[status] + ' 点击管理更新';
    $('updateVersion').textContent = '当前版本 v' + version + ' · Windows x64';
    $('updateStatus').textContent = messages[status];
    $('updateProgress').hidden = status !== 'downloading';
    $('updateProgress').value = percent;
    check.disabled = busy;
    download.hidden = !offered;
    folder.hidden = status !== 'ready';
    if (busy) timer = setTimeout(() => refresh(), 650);
  }
  async function refresh(cmd) {
    clearTimeout(timer);
    const id = ++requestId;
    try {
      const data = cmd ? await tool('updates',cmd) : await (await fetch('/api/updates')).json();
      if (id === requestId) render(data);
    } catch (e) {
      if (id !== requestId) return;
      $('updateStatus').textContent = e.message;
      check.disabled = false;
    }
  }
  button.onclick = () => { panel.showModal(); refresh(); };
  check.onclick = () => refresh('check');
  download.onclick = () => refresh('download');
  folder.onclick = () => refresh('folder');
  $('cleanOutput').onclick = async () => {
    try {
      await tool('companion','open');
      notice('已请求打开无边框输出，请选择游戏窗口或采集卡。');
    } catch (e) { notice(e.message); }
  };
  window.addEventListener('studio-ready', () => refresh());
  refresh();
})();
