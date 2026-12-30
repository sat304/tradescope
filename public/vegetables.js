import { comparePrice, priceForWeight } from './vegetable-model.js';

const vegetables = [
  ['にんじん', '🥕'], ['たまねぎ', '🧅'], ['キャベツ', '🥬'], ['トマト', '🍅'],
  ['だいこん', '🌱'], ['はくさい', '🥬'], ['レタス', '🥬'], ['ねぎ', '🌿'],
  ['ばれいしょ', '🥔', 'じゃがいも'], ['きゅうり', '🥒'],
];
const directionText = { lower: 'やすい', similar: '同じくらい', higher: 'たかい' };
const element = (id) => document.getElementById(id);
const yen = (value) => `${value.toLocaleString('ja-JP')}円`;
const dateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const fullDateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeZone: 'UTC' });
const weekLabel = (date, formatter = dateFormat) => `${formatter.format(new Date(date))}の週`;

function create(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function startGame({ items, weeks, sourceWorkbook }) {
  const latest = weeks.at(-1);
  const screens = [element('choose'), element('guess'), element('result')];
  const steps = document.querySelectorAll('.steps li');
  const form = element('price-form');
  const weight = element('weight');
  const tagPrice = element('tag-price');
  let selected;
  const available = vegetables.map(([name, icon, displayName]) => ({
    name: displayName ?? name, icon, index: items.indexOf(name),
  })).filter(({ index }) => index >= 0 && Number.isFinite(latest.prices[index]));

  if (!available.length) throw new Error('No current retail prices');

  const date = element('survey-date');
  date.textContent = weekLabel(latest.date);
  date.title = weekLabel(latest.date, fullDateFormat);
  if (/^https:\/\/www\.maff\.go\.jp\/j\/zyukyu\/anpo\/kouri\/k_yasai\/attach\/xls\/h22index-\d+\.xlsx$/.test(sourceWorkbook)) {
    element('source-workbook').href = sourceWorkbook;
  }

  function showStep(index) {
    screens.forEach((screen, position) => {
      screen.hidden = position !== index;
      if (position === index) steps[position].setAttribute('aria-current', 'step');
      else steps[position].removeAttribute('aria-current');
    });
    element(screens[index].getAttribute('aria-labelledby')).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function chooseVegetable(vegetable, practice = false) {
    selected = { ...vegetable, practice };
    form.reset();
    element('selected-icon').textContent = vegetable.icon;
    element('guess-title').textContent = `${vegetable.name}のねだんを予想！`;
    element('weight-tip').textContent = practice
      ? '練習の値札は400gで198円。どんな結果になるかな？'
      : '重さと値段は、同じ袋やパックの表示を見よう。';
    if (practice) {
      weight.value = 400;
      tagPrice.value = 198;
    }
    showStep(1);
  }

  for (const vegetable of available) {
    const button = create('button', '', 'vegetable');
    button.type = 'button';
    const icon = create('span', vegetable.icon, 'vegetable-icon');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, create('span', vegetable.name));
    button.addEventListener('click', () => chooseVegetable(vegetable));
    element('vegetable-picker').append(button);
  }

  function showComparison(event) {
    event.preventDefault();
    const grams = weight.valueAsNumber;
    const shelfPrice = tagPrice.valueAsNumber;
    const prediction = new FormData(form).get('prediction');
    const { index, name, practice } = selected;
    const result = comparePrice({
      pricePerKg: latest.prices[index],
      normalRatio: latest.normal[index],
      grams,
      shelfPrice,
    });
    element('prediction-feedback').textContent = prediction === result.direction
      ? '予想どおり！'
      : `「${directionText[prediction]}」と予想したね`;
    element('result-title').textContent = `全国平均より ${directionText[result.direction]}`;
    if (result.direction === 'similar') element('result-title').textContent = '全国平均と同じくらい';
    const difference = result.difference;
    element('difference').textContent = difference === 0
      ? `${name}${grams}gで、全国平均と同じねだんだよ。`
      : `${name}${grams}gで、全国平均より${yen(Math.abs(difference))}${difference < 0 ? '安い' : '高い'}よ。`;

    const prices = [[practice ? '練習の値札' : '見つけた値札', shelfPrice], ['全国の平均', result.average]];
    if (result.usual !== null) prices.push(['この時期の相場（目安）', result.usual]);
    element('price-comparison').replaceChildren(...prices.map(([label, amount]) => {
      const row = create('div', '');
      row.append(create('dt', label), create('dd', yen(amount)));
      return row;
    }));

    const past = weeks.slice(0, -1).filter((record) => record.prices[index] !== null).slice(-3).reverse();
    element('recent-prices').hidden = past.length === 0;
    element('recent-prices').open = false;
    element('history').replaceChildren(...past.map((record) =>
      create('li', `${weekLabel(record.date, fullDateFormat)}　約${yen(priceForWeight(record.prices[index], grams))}（${grams}g）`),
    ));
    showStep(2);
  }

  element('practice').addEventListener('click', () => {
    chooseVegetable(available.find(({ name }) => name === 'にんじん') ?? available[0], true);
  });
  element('change-item').addEventListener('click', () => showStep(0));
  element('next-item').addEventListener('click', () => showStep(0));
  element('retry').addEventListener('click', () => showStep(1));
  form.addEventListener('submit', showComparison);
  element('game').hidden = false;
  element('load-status').hidden = true;
}

try {
  const response = await fetch('./vegetable-data.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  startGame(await response.json());
} catch (error) {
  element('load-status').textContent = 'ねだんを読みこめなかったよ。ページを開き直してね。';
  console.error(error);
}
