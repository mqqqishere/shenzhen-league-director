(() => {
  const get = id => document.getElementById(id);
  const dialog = get('tutorial'), content = get('lessonContent'), nav = get('lessonNav');
  const wiringLesson = {label: '直播伴侣接线', title: '直播伴侣 · 捕获无边框节目'};
  const lessons = [
    {
      label: '切场与赛前设置', title: '播出、排赛程与手动换场',
      body: '<video controls playsinline muted preload="metadata" poster="/tutorial/poster.jpg" src="/tutorial/director.mp4" aria-label="深圳联赛切场与赛前设置"></video><div class="filmLinks"><button type="button" id="voiceOn">听中文讲解</button><button type="button" id="watchWiring">直播伴侣接线</button><button type="button" data-time="0">看切场</button><button type="button" data-time="32.3">排赛程</button><button type="button" data-time="66.5">换地图</button><button type="button" data-time="76.0" data-next-match>手动切换下一场</button></div><p class="tourTip" id="filmTip">全长 1 分 55 秒。点上方按钮可直接跳到对应操作。</p>'
    },
    wiringLesson,
    {
      label: '观战机与导播机', title: '把数据和游戏画面送到导播机',
      body: '<ol class="routes"><li><strong>比分数据 · 局域网</strong><p>两台电脑接同一局域网。观战机 A 打开 ValorantHud v2.0.0beta8，进入「作为发送端」，选好游戏窗口，点「开始读取计分板」。确认能读到选手后，在连接方式选「手动连接」，点「确认无误后开始发送数据」，复制界面显示的地址，例如 <code>ws://192.168.1.50:8765</code>。</p><p>导播机 B 打开「接线设置」，将 A 复制的地址粘贴到「WebSocket 广播地址」并保存。收到选手数据后，等一次准备阶段的比分读取，在导播台底部核对「观战比分」。预览选「原版选手卡＋顶部比分」，点「播出」。</p></li><li><strong>游戏画面 · 视频输入</strong><p>将 A 的观战画面经 HDMI 输出到采集卡，采集卡的 USB 端接 B，并让 HDMI 输出显示同一观战画面。如果 B 已有干净的观战预览窗口，也可直接使用该窗口。</p></li></ol>'
    },
    {
      label: '赛前设置', title: '赛前设置 · 战队、赛程和地图',
      body: `<p>在导播机主页找到「场景库」。先点下方的<strong>「赛程与队徽」</strong>，把演练用的队伍和场次换成这次比赛的资料。</p>
<ol>
<li><strong>改队名、换队徽。</strong>展开「战队资料」，在已有队伍那一行直接改队名和英文简称，点该行队徽可换图。要加新队，在上方填写战队名称，点「＋ 新增战队」。</li>
<li><strong>排赛程。</strong>展开「比赛安排 · 北京时间」。已有场次可以直接改。增加比赛就点「添加场次」，在新行填写开赛日期和时间、选择左队和右队。用「移除」删掉多余的示例场次。</li>
<li><strong>选本场并保存。</strong>在上方「本场对阵」选即将开打的场次，核对两边的队名和队徽。观战席位 1–5 对应左队，6–10 对应右队。正式比赛取消勾选「标注模拟赛程」，点「保存并同步到待机和 HUD」。到待机预览核对对阵和倒计时。下一场开打前，在这里选新场次并保存。</li>
<li><strong>改本局地图。</strong>回到主页，在「场景库」下方的<strong>「比赛地图」</strong>下拉框选图。看到「地图已更新」就已保存。点「比赛开场」，在右侧待播预览核对地图，准备开播时再点「播出」。同一场打到第二张图，也在这里换图。</li>
</ol>
<p class="tourTip"><strong>倒计时和高亮怎么走？</strong> 时间按北京时间计算。例如填 20:00 开赛，19:55 待机页会显示 00:05:00。保存「本场对阵」后，时刻表持续高亮这场，到点停在 00:00:00。换场时选下一场并保存。比赛延期就在「比赛安排」改开赛时间并保存。尚未指定本场时，待机页自动高亮下一场待开赛的比赛。</p>
<div class="filmLinks"><button type="button" data-setup="schedule">打开赛程与队徽</button><button type="button" data-setup="map">定位比赛地图</button><button type="button" id="watchNextMatch">看换场实录</button></div>`
    }
  ];
  let current = 0, returnToWiring = false;
  function releaseFilm() {
    const film = content.querySelector('video');
    if (film) { film.onerror = null; film.pause(); film.removeAttribute('src'); film.load(); }
  }
  function show(index, focus = false) {
    releaseFilm();
    current = index;
    const lesson = lessons[index];
    content.innerHTML = '<h3>' + lesson.title + '</h3>' + (lesson.body || '');
    if (lesson === wiringLesson) {
      const steps = get('wiringSteps').firstElementChild.cloneNode(true);
      content.append(steps);
      const image = new Image(); image.className = 'layerOrder'; image.src = '/tutorial/clean-setup.png';
      image.alt = '选择游戏窗口或采集卡，预览后进入无边框输出'; content.append(image);
    }
    const watchNextMatch = get('watchNextMatch');
    if (watchNextMatch) watchNextMatch.onclick = () => { show(0, true); content.querySelector('[data-next-match]').click(); };
    for (const shortcut of content.querySelectorAll('[data-setup]')) {
      shortcut.onclick = () => {
        returnToWiring = false;
        dialog.close();
        if (shortcut.dataset.setup === 'schedule') get('scheduleBtn').click();
        else { get('map').scrollIntoView({block: 'center'}); get('map').focus(); }
      };
    }
    [...nav.children].forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    get('lessonPage').textContent = (index + 1) + ' / ' + lessons.length;
    get('lessonPrev').disabled = index === 0;
    get('lessonNext').textContent = index === lessons.length - 1 ? '完成教程' : '下一步';
    content.scrollTop = 0;
    if (focus) content.focus({preventScroll:true});
    const film = content.querySelector('video');
    if (film) {
      get('watchWiring').onclick = () => show(1, true);
      const play = () => film.play().catch(() => {});
      get('voiceOn').onclick = () => { film.muted = false; play(); };
      for (const jump of content.querySelectorAll('[data-time]')) jump.onclick = () => {
        film.currentTime = Number(jump.dataset.time); play();
      };
      film.onerror = () => { get('filmTip').textContent = '此浏览器无法播放演示。请用 Chrome 或 Edge 打开导播台，或继续查看图文步骤。'; };
      play();
    }
  }
  for (const [index, lesson] of lessons.entries()) {
    const button = document.createElement('button');
    button.textContent = lesson.label;
    button.onclick = () => show(index, true);
    nav.append(button);
  }
  function open(index) { if (!dialog.open) dialog.showModal(); show(index); }
  get('helpTutorial').onclick = () => open(0);
  get('closeTutorial').onclick = () => dialog.close();
  get('lessonPrev').onclick = () => { if (current > 0) show(current - 1, true); };
  get('lessonNext').onclick = () => { if (current < lessons.length - 1) show(current + 1, true); else dialog.close(); };
  get('companionHelp').onclick = () => {
    returnToWiring = true;
    get('wire').close();
    open(lessons.indexOf(wiringLesson));
  };
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    releaseFilm();
    content.replaceChildren();
    if (returnToWiring) {
      returnToWiring = false;
      get('wire').showModal();
      get('companionHelp').focus();
    }
  });
  if (new URLSearchParams(location.search).get('tutorial') === '1') open(0);
})();
