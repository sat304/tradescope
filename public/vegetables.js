import { compareLastYear, day, recentTrend } from './vegetable-model.js';

const vegetables = [
  ['にんじん', '🥕'], ['たまねぎ', '🧅'], ['キャベツ', 'icon-cabbage'], ['トマト', '🍅'],
  ['だいこん', '🌱'], ['はくさい', 'icon-napa'], ['レタス', 'icon-lettuce'], ['ねぎ', 'icon-negi'],
  ['ばれいしょ', '🥔', 'じゃがいも'], ['きゅうり', '🥒'],
];
const element = (id) => document.getElementById(id);
const shortDate = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeZone: 'UTC' });
const weekLabel = (date, format = shortDate) => `${format.format(new Date(date))}の週`;
const yen = (price) => `${(price / 10).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}円`;

function create(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function vegetableIcon(icon) {
  const graphic = icon.startsWith('icon-') ? create('span', '', `produce-icon ${icon}`) : create('span', icon);
  graphic.setAttribute('aria-hidden', 'true');
  return graphic;
}

function displayPrices(container, readings, dateFormat = shortDate) {
  element(container).replaceChildren(...readings.map(([label, reading]) => {
    const row = create('div', '');
    row.append(
      create('dt', `${label} · ${weekLabel(reading.date, dateFormat)}`),
      create('dd', yen(reading.price)),
      create('span', '100gあたり', 'unit'),
    );
    return row;
  }));
}

function showYearComparison(weeks, index) {
  const { current, previous } = compareLastYear(weeks, index);
  element('year-comparison').open = false;
  const insight = element('year-insight');
  if (current.price === null) {
    insight.textContent = '最新週のねだんは出ていないので、去年とはくらべられないよ。';
    displayPrices('year-prices', []);
    return;
  }

  if (!previous) {
    insight.textContent = '去年の同じ時期のねだんは出ていないよ。';
    displayPrices('year-prices', []);
    return;
  }

  const difference = current.price - previous.price;
  const words = difference < 0 ? 'やすいよ！' : difference > 0 ? 'たかいよ！' : '同じねだんだよ。';
  insight.textContent = `去年の今ごろとくらべると、${words}`;
  displayPrices('year-prices', [['今年', current], ['去年', previous]], fullDate);
}

function drawChart(canvas, { start, end, points }) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;

  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(scale, scale);

  const values = points.filter(({ price }) => price !== null).map(({ price }) => price / 10);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const interval = Math.max(2, Math.ceil((maximum - minimum) / 3 / 5) * 5);
  const floor = Math.max(0, Math.floor(minimum / interval) * interval - interval);
  const ceiling = Math.ceil(maximum / interval) * interval + interval;
  const left = 43;
  const right = width - 11;
  const top = 13;
  const bottom = height - 27;
  const x = (time) => left + (right - left) * (time - start) / (end - start);
  const y = (value) => bottom - (bottom - top) * (value - floor) / (ceiling - floor);

  context.font = '12px system-ui, sans-serif';
  context.fillStyle = '#4b655a';
  context.strokeStyle = '#e7ddc9';
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (let value = floor; value <= ceiling; value += interval) {
    context.fillText(`${value}円`, left - 6, y(value));
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
  }

  const labels = [start, end - 61 * day, end - 30 * day, end];
  context.textBaseline = 'top';
  labels.forEach((time, index) => {
    context.textAlign = ['left', 'center', 'center', 'right'][index];
    context.fillText(shortDate.format(time), x(time), bottom + 7);
  });

  context.strokeStyle = '#217251';
  context.fillStyle = '#217251';
  context.lineWidth = 2.75;
  context.lineJoin = 'round';
  let lastTime = -Infinity;
  context.beginPath();
  for (const { date, price } of points) {
    if (price === null) {
      lastTime = -Infinity;
      continue;
    }
    const time = Date.parse(date);
    if (time - lastTime > 10 * day) context.moveTo(x(time), y(price / 10));
    else context.lineTo(x(time), y(price / 10));
    lastTime = time;
  }
  context.stroke();

  for (const { date, price } of points) {
    if (price === null) continue;
    context.beginPath();
    context.arc(x(Date.parse(date)), y(price / 10), 3.4, 0, Math.PI * 2);
    context.fill();
  }
}

function startDashboard({ items, weeks, sourceWorkbook }) {
  const mostRecentWeek = weeks.at(-1).date;
  element('survey-date').textContent = `調査 ${weekLabel(mostRecentWeek)}`;
  if (/^https:\/\/www\.maff\.go\.jp\/j\/zyukyu\/anpo\/kouri\/k_yasai\/attach\/xls\/h22index-\d+\.xlsx$/.test(sourceWorkbook)) {
    element('source-workbook').href = sourceWorkbook;
  }

  const choose = element('choose');
  const details = element('details');
  const canvas = element('price-chart');
  let displayedTrend;

  function showVegetable(index, name, icon) {
    const data = recentTrend(weeks, index);
    const { latest, previous, points } = data;
    const heading = element('vegetable-title');
    const insight = element('insight');

    heading.textContent = name;
    element('selected-icon').replaceChildren(vegetableIcon(icon));
    element('trend').hidden = !latest;
    element('no-price').hidden = Boolean(latest);
    insight.hidden = !latest;
    insight.dataset.direction = 'same';
    if (latest) {
      const pairs = [[latest.date === mostRecentWeek ? '最新のねだん' : '直近に出たねだん', latest]];
      if (previous) {
        pairs.push(['約1か月前', previous]);
        const change = latest.price - previous.price;
        insight.dataset.direction = change < 0 ? 'lower' : change > 0 ? 'higher' : 'same';
        const words = change < 0 ? 'やすくなったよ！' : change > 0 ? 'たかくなったよ！' : '同じねだんだよ。';
        insight.textContent = `約1か月前より、${words}`;
      } else {
        insight.textContent = '約1か月前のねだんは出ていないよ。';
      }
      displayPrices('prices', pairs);
      element('price-history').replaceChildren(...[...points].reverse().map(({ date, price }) => {
        const row = create('tr', '');
        row.append(create('td', weekLabel(date, fullDate)), create('td', price === null ? '公表なし' : yen(price)));
        return row;
      }));
      element('weekly-data').open = false;
      canvas.setAttribute('aria-label', `${name}のここ3か月の全国平均価格。100gあたり${weekLabel(latest.date)}は${yen(latest.price)}。`);
    }

    showYearComparison(weeks, index);
    displayedTrend = data;
    choose.hidden = true;
    details.hidden = false;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (latest) drawChart(canvas, data);
  }

  for (const [name, icon, displayName = name] of vegetables) {
    const index = items.indexOf(name);
    if (index === -1) continue;
    const button = create('button', '', 'vegetable');
    button.type = 'button';
    const graphic = create('span', '', 'vegetable-icon');
    graphic.append(vegetableIcon(icon));
    button.append(graphic, create('span', displayName));
    button.addEventListener('click', () => showVegetable(index, displayName, icon));
    element('vegetable-picker').append(button);
  }
  element('back').addEventListener('click', () => {
    details.hidden = true;
    choose.hidden = false;
    element('choose-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  new ResizeObserver(() => {
    if (!details.hidden && displayedTrend?.latest) drawChart(canvas, displayedTrend);
  }).observe(canvas);

  element('dashboard').hidden = false;
  element('load-status').hidden = true;
}

try {
  const response = await fetch('./vegetable-data.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  startDashboard(await response.json());
} catch (error) {
  element('load-status').textContent = 'ねだんを読みこめなかったよ。ページを開き直してね。';
  console.error(error);
}
