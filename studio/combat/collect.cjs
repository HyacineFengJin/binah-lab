'use strict'
// 离线对照，不参与工作台逻辑。只复用复核过的操作时刻、面板和观测数字。
const fs = require('node:fs')
const path = require('node:path')
const folder = fs.existsSync(path.join(__dirname, '../v09/records.json')) ? '../v09' : '../..'
const root = path.resolve(__dirname, folder)
const rec = require(path.join(root, 'records.json'))
const observed = require(path.join(root, 'observations.json'))
const steps = fs
  .readFileSync(path.join(root, 'results/checked/steps.csv'), 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => row.slice(1, -1).split('","'))
  .filter((r) => r[1] === '录像复核')
const cases = ['field', 'city', 'hestia', 'snow', 'yumi', 'otogi']
const collected = []
function add(name, plan, rec, obs, lags) {
  const video = 'https://www.bilibili.com/video/' + obs.video + '/'
  const observed = rec.bursts
    .filter((x) => x.run === name)
    .flatMap(({ serial, hits }) =>
      hits.map(([, left, hp, , right, , amount], j) => [serial, j + 1, left, right, hp, amount]),
    )
  const casts = plan.steps.map((s) => [s.actor, s.target, Math.round(s.time * 30)])
  const invulnerable = plan.boss.events?.map((e) => [e.time, e.duration]) || []
  collected.push({
    name,
    video,
    goal: plan.goal,
    team: plan.team,
    terrain: plan.terrain,
    opening: plan.opening,
    invulnerable,
    casts,
    observed,
    lags,
    totals: obs.totals,
  })
}

for (const id of cases) {
  const c = require(path.join(root, 'results/checked/', id + '-ref.json')).config
  const ids =
    id === 'city' ? [10073, 10059, 13000, 10007, 20022, 20020] : [10035, 10059, 13000, 10007, 20008, 20020]
  const names =
    id === 'city'
      ? ['水忧', '未花', '茜', '真纪', '春风华', '日鞠']
      : ['忧', '未花', '茜', '真纪', '亚子', '日鞠']
  const actorOf = (n) => names.indexOf(n)
  const team = rec.panels[id].map(([, level, stars, weapon, bond, gear, attack, lv], i) => {
    const [ex, ns, ps, ss] = Array.from(lv || 'MMMM', (z, k) => (z === 'M' ? (k ? 10 : 5) : Number(z)))
    const inferred = i === 1 && c.critBase === 241 ? [8, 7, 7] : [c.tier, c.tier, c.tier]
    return {
      id: ids[i],
      level,
      stars: stars ?? 5,
      weapon: weapon ?? 50,
      bond: bond ?? 20,
      gear: Array.from(gear || inferred, Number),
      attack: attack ?? (c.atk[i] || undefined),
      ex,
      ns,
      ps,
      ss,
    }
  })
  // 这一局只记录了后排攻击支援合计假设和日鞠的假设面板。
  if (id === 'field') team[4].attack = (c.support - Math.floor(team[5].attack / 10)) * 10
  const rows = steps
    .filter((r) => r[0] === id)
    .map(([, version, n, t, name, target, slot, cost], i) => {
      const actor = actorOf(name)
      return {
        i,
        actor,
        t: Math.round(+t * 30) / 30,
        ex: team[actor].ex,
        id: ids[actor],
        form: 0,
        valid: true,
        cost: Number(cost),
        target: target ? actorOf(target) : null,
      }
    })
  const boss = {
    id: 'custom',
    name: '比纳',
    level: 80,
    hp: 7000000,
    def: 5000,
    evade: 100,
    armor: 'HeavyArmor',
    bullet: 'Pierce',
    critRes: 20,
    critDmgRes: 8000,
    studentDebuffs: { StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 },
    events: [],
  }
  const move = c.move?.match(/P3:([\d.]+)-([\d.]+)/)
  if (move) boss.events.push({ kind: 'invulnerable', time: +move[1], duration: +move[2] - Number(move[1]) })
  const plan = {
    team,
    boss,
    terrain: id === 'city' ? 'urban' : 'outdoor',
    duration: 180,
    opening: c.open,
    steps: rows.map((r) => ({ ...r, time: r.t })),
    goal: observed[id].duration,
  }
  add(id, plan, rec, observed[id], { 2: c.akaneLag, 4: c.akoLag, 5: c.himariLag })
}
{
  const holdout = require(path.join(root, 'holdout.json'))
  const rec = holdout.records
  const plan = {
    team: [10035, 10059, 13000, 10007, 20008, 20020].map((id) => ({ id })),
    boss: {},
    terrain: 'outdoor',
    opening: 2,
  }
  plan.goal = 67.633
  plan.boss.studentDebuffs = { StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 }
  plan.team = rec.panels.yeming.map(([, level, stars, weapon, bond, equips, , lv], i) => {
    const skills = Array.from(lv || 'MMMM', (v, n) => (v === 'M' ? (n ? 10 : 5) : Number(v)))
    return {
      id: plan.team[i].id,
      level,
      stars: stars ?? 5,
      weapon: weapon ?? 50,
      bond,
      altBond: i === 2 ? 12 : 0,
      gear: Array.from(equips || '777', Number),
      ex: skills[0],
      ns: skills[1],
      ps: skills[2],
      ss: skills[3],
    }
  })
  const tick = [270, 828, 877, 889, 893, 1311, 1590, 1599, 1604, 1727, 1902]
  plan.steps = rec.swaps.yeming.map(([, slot, name], i) => {
    const actor = ['忧', '未花', '茜', '真纪', '亚子', '日鞠'].indexOf(name)
    return { actor, target: [0, 4, 5].includes(actor) ? 1 : null, time: tick[i] / 30 }
  })
  add('yeming', plan, rec, holdout.observations.yeming)
}
fs.writeFileSync(
  __dirname + '/fixtures.json',
  '[\n' + collected.map((f) => JSON.stringify(f)).join(',\n') + '\n]\n',
)
