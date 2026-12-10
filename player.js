const dates = document.querySelector('#dates');
const issues = document.querySelector('#issues');
const heading = document.querySelector('#episode-title');
let player = document.querySelector('iframe');
let youtubePlayer;
let readyPlayer;
let activeEnd;
let captionsOffUntil = 0;
const original = document.querySelector('#original');
const selection = document.querySelector('#selection');
let episode;
let expanded;

const youtubeAPI = new Promise(resolve => {
  window.onYouTubeIframeAPIReady = () => resolve(window.YT);
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  document.head.append(script);
});

function replacePlayer(src) {
  const frame = player.cloneNode(false);
  frame.removeAttribute('src');
  if (src) frame.src = src;
  player.replaceWith(frame);
  player = frame;
  youtubePlayer?.destroy();
  youtubePlayer = undefined;
  readyPlayer = undefined;
  if (!src) return;

  youtubeAPI.then(YT => {
    if (player !== frame) return;
    function disableInitialCaptions({ target }) {
      if (Date.now() > captionsOffUntil) return;
      disableCaptions(target);
    }
    youtubePlayer = new YT.Player(frame, {
      events: {
        onReady(event) {
          if (player !== frame) return;
          readyPlayer = event.target;
          disableInitialCaptions(event);
        },
        onApiChange: disableInitialCaptions,
        onStateChange(event) {
          if (event.data !== 1 || player !== frame) return;
          captionsOffUntil = Date.now() + 2500;
          disableCaptions(event.target);
        },
      },
    });
  });
}

function disableCaptions(target) {
  if (!target?.getOptions?.()?.includes('captions')) return;
  const track = target.getOption('captions', 'track');
  if (track && Object.keys(track).length) target.setOption('captions', 'track', {});
}

setInterval(() => {
  if (Date.now() < captionsOffUntil) disableCaptions(readyPlayer);
  if (readyPlayer?.getPlayerState() === 1 && readyPlayer.getCurrentTime() >= activeEnd) {
    readyPlayer.pauseVideo();
  }
}, 120);

function formatTime(seconds) {
  const parts = new Date(seconds * 1000).toISOString().slice(11, 19);
  return seconds < 3600 ? parts.slice(3) : parts;
}

function makeButton(label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  return button;
}

function setExpanded(item, value) {
  item.button.setAttribute('aria-expanded', String(value));
  item.summary.hidden = !value;
}

function selectIssue(item, issue, end) {
  if (expanded === item) {
    setExpanded(item, false);
    expanded = undefined;
    return;
  }
  if (expanded) setExpanded(expanded, false);
  expanded = item;
  setExpanded(item, true);

  const params = new URLSearchParams({
    autoplay: '1',
    cc_load_policy: '0',
    enablejsapi: '1',
    origin: location.origin,
    controls: '0',
    rel: '0',
    playsinline: '1',
    start: String(issue.start),
  });
  selection.textContent = issue.title;
  original.href = 'https://www.youtube.com/watch?v=' + episode.videoId + '&t=' + issue.start + 's';
  activeEnd = end;
  captionsOffUntil = Date.now() + 2500;
  if (readyPlayer?.getVideoData()?.video_id === episode.videoId) {
    readyPlayer.seekTo(issue.start, true);
    readyPlayer.playVideo();
  } else {
    replacePlayer('https://www.youtube.com/embed/' + episode.videoId + '?' + params);
  }
}

function showEpisode(next, dateButton) {
  episode = next;
  expanded = undefined;
  replacePlayer();
  original.href = 'https://www.youtube.com/watch?v=' + episode.videoId;
  original.hidden = false;
  selection.textContent = '재생할 이슈를 선택하세요.';
  dates.querySelector('[aria-current]')?.removeAttribute('aria-current');
  dateButton.setAttribute('aria-current', 'true');
  heading.textContent = episode.date.replaceAll('-', '.') + ' 방송';
  issues.replaceChildren();

  const allIssues = episode.chapters.flatMap(chapter => chapter.issues);
  let index = 0;
  for (const chapter of episode.chapters) {
    const title = document.createElement('h3');
    title.textContent = chapter.title;
    issues.append(title);
    for (const issue of chapter.issues) {
      const end = allIssues[index + 1]?.start ?? episode.duration;
      const button = makeButton(issue.title);
      const range = document.createElement('span');
      range.className = 'range';
      range.textContent = formatTime(issue.start) + '–' + formatTime(end);
      button.prepend(range);

      const summary = document.createElement('p');
      summary.className = 'summary';
      summary.id = 'issue-' + index++;
      summary.textContent = issue.summary;
      button.setAttribute('aria-controls', summary.id);
      const item = { button, summary };
      setExpanded(item, false);
      button.addEventListener('click', () => selectIssue(item, issue, end));
      issues.append(button, summary);
    }
  }
}

async function loadEpisodes() {
  const response = await fetch('./episodes.json');
  if (!response.ok) throw new Error('Could not load episodes');
  const episodes = await response.json();
  for (const entry of episodes) {
    const button = makeButton(entry.date.replaceAll('-', '.'));
    button.addEventListener('click', () => showEpisode(entry, button));
    dates.append(button);
    if (!episode) showEpisode(entry, button);
  }
  if (!episode) selection.textContent = '정리된 방송이 없습니다.';
}

loadEpisodes().catch(() => {
  selection.textContent = '방송 목록을 불러오지 못했습니다. 페이지를 새로고침하세요.';
});

