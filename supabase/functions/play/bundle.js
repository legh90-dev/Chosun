// src/data/events.ts
var ie = [
	1,
	2,
	3,
	5
], ae = [];
function oe(e, t = ae) {
	return t.filter((t) => ie.includes(t.rate) && !(t.start && e < Date.parse(t.start)) && !(t.end && e >= Date.parse(t.end))).reduce((e, t) => e && e.rate >= t.rate ? e : t, null);
}
var se = (e) => (e - 1) * 10 + 1, i = (e) => 1 + (e - 1) / 10, a = (e) => 4 + 1.1 * e ** 1.25, o = {
	few: 9,
	many: 1650,
	curve: 1.6
}, s = [
	[1, 1],
	[500, 2],
	[600, 3],
	[700, 5],
	[800, 8],
	[900, 12]
], c = (e) => e >= 1e3 ? 0 : Math.round(a(e) * (o.few + o.many * (e / 1e3) ** o.curve)) * ((e) => s.reduce((t, [n, r]) => e >= n ? r : t, 1))(e), l = (e) => 3 * (e - 1), u = [
	"str",
	"agi",
	"qi",
	"wis",
	"kill",
	"vit"
], d = () => ({
	str: 0,
	agi: 0,
	qi: 0,
	wis: 0,
	kill: 0,
	vit: 0
}), f = (e) => u.reduce((t, n) => t + e[n], 0), p = {
	swordsman: "str",
	archer: "agi",
	taoist: "qi",
	monk: "wis",
	fighter: "kill"
}, m = 1.3, h = [
	{
		upTo: 200,
		percent: 100
	},
	{
		upTo: 500,
		percent: 80
	},
	{
		upTo: 900,
		percent: 60
	},
	{
		upTo: 1400,
		percent: 40
	},
	{
		upTo: 1e400,
		percent: 20
	}
];
function g(e, t = !1) {
	let n = 0, r = 0;
	for (let { upTo: t, percent: i } of h) n += Math.max(0, Math.min(e, t) - r) * i, r = t;
	return n / 100 * (t ? m : 1);
}
var _ = {
	attack: .001,
	penetration: 2e-4,
	attackSpeed: 5e-4,
	accuracy: 1e-4,
	evasion: 12e-5,
	skillDamage: .0011,
	maxMp: .0015,
	mpRegen: .0015,
	defense: .0012,
	healing: .001,
	resist: 6e-4,
	critChance: 3e-4,
	critDamage: 8e-4,
	comboChance: 2e-4,
	maxHp: .0014,
	specialtyAttack: 5e-4
};
function ee(e, t) {
	let n = p[e], r = (e) => g(t[e], e === n), [i, a, o, s, c, l] = u.map(r), d = _;
	return {
		rate: {
			attack: i * d.attack + r(n) * d.specialtyAttack,
			defense: s * d.defense,
			maxHp: l * d.maxHp,
			maxMp: o * d.maxMp,
			mpRegen: o * d.mpRegen
		},
		add: {
			penetration: i * d.penetration,
			attackSpeed: a * d.attackSpeed,
			accuracy: a * d.accuracy,
			evasion: a * d.evasion,
			skillDamage: o * d.skillDamage,
			healing: s * d.healing,
			resist: s * d.resist,
			critChance: c * d.critChance,
			critDamage: c * d.critDamage,
			comboChance: c * d.comboChance
		}
	};
}
var te = {
	swordsman: {
		str: 40,
		agi: 0,
		qi: 10,
		wis: 10,
		kill: 15,
		vit: 25
	},
	archer: {
		str: 20,
		agi: 40,
		qi: 0,
		wis: 5,
		kill: 15,
		vit: 20
	},
	taoist: {
		str: 0,
		agi: 0,
		qi: 45,
		wis: 15,
		kill: 15,
		vit: 25
	},
	monk: {
		str: 15,
		agi: 0,
		qi: 20,
		wis: 40,
		kill: 0,
		vit: 25
	},
	fighter: {
		str: 20,
		agi: 15,
		qi: 0,
		wis: 0,
		kill: 40,
		vit: 25
	}
};
function v(e, t, n = d()) {
	let r = te[e], i = d();
	for (let e = 0; e < t; e++) {
		let e = null;
		for (let t of u) r[t] > 0 && (e === null || (n[t] + i[t] + 1) / r[t] < (n[e] + i[e] + 1) / r[e]) && (e = t);
		i[e]++;
	}
	return i;
}
var ne = (e) => Object.fromEntries(u.map((t) => [t, e[t]])), re = ["archer", "swordsman"];
function e(e, t) {
	let { hp: n = 1, attack: r = 1, defense: i = 1, reward: o = n } = t, s = e - 1, c = Math.max(0, e - 4) * .9, u = 16 + 3.6 * s - c, d = 2 + 1.3 * s, f = 100 + 20 * s, p = Math.min(1e3, se(e) + 4), m = function(e) {
		let [t, n, r] = [
			.3,
			.2,
			.35
		], i = {
			offense: 0,
			defense: 0,
			hp: 0
		};
		for (let a of re) {
			let { rate: o, add: s } = ee(a, v(a, l(e)));
			i.offense += (1 + o.attack) * (1 + s.comboChance * .6) * ((1 + n + s.attackSpeed) / (1 + n)) * ((1 + (t + s.critChance) * (.6 + s.critDamage)) / (1 + t * .6)) * (1 + r * s.skillDamage), i.defense += 1 + o.defense, i.hp += 1 + o.maxHp;
		}
		let a = re.length;
		return {
			offense: i.offense / a,
			defense: i.defense / a,
			hp: i.hp / a
		};
	}(p), h = 1 + 1 * Math.min(1, e / 25), g = (3 + e * .9) * o;
	return {
		level: p,
		maxHp: Math.round(u * (2 + e * .055) * n * m.offense),
		attack: Math.round((d * m.defense + f * .055 * m.hp) * r * h),
		defense: Math.round(c * i * m.offense),
		exp: Math.round(a(p) * o),
		gold: [Math.round(g * .65), Math.round(g * 1.35)]
	};
}
var t = (e, t, n = {}) => ({
	kind: "melee",
	range: e,
	windup: t,
	rate: 1,
	...n
}), n = (e, t, n, r = "ghostFire", i = {}) => ({
	kind: "shot",
	range: e,
	windup: t,
	rate: 1,
	speed: n,
	count: 1,
	spread: 0,
	look: r,
	...i
}), r = (e, t, n, r = 1.4) => ({
	kind: "charge",
	range: e,
	windup: t,
	speed: n,
	rate: r
}), y = (e, t, n, r = {}) => ({
	kind: "area",
	range: e * .85,
	radius: e,
	windup: t,
	rate: n,
	...r
}), b = (e, t = .35) => ({
	kind: "blink",
	range: e,
	windup: t,
	rate: 1
}), x = (e, t) => ({
	every: e,
	move: t
}), S = {
	rate: .4,
	sec: 2
}, C = {
	rate: .25,
	sec: 5
}, ce = {
	rank: "normal",
	speed: 2.7,
	radius: .24,
	detectRange: 4,
	leashRange: 10,
	attackCooldown: 1.4,
	basic: t(.85, .34),
	knockback: .3,
	evasion: .02
}, w = {
	rank: "normal",
	speed: 3.2,
	radius: .32,
	detectRange: 5.5,
	leashRange: 12,
	attackCooldown: 1.2,
	basic: t(.95, .32),
	knockback: .2,
	evasion: .04
}, T = {
	rank: "normal",
	speed: 2.1,
	radius: .42,
	detectRange: 5.5,
	leashRange: 11,
	attackCooldown: 1.8,
	basic: t(1.25, .7),
	knockback: .05,
	evasion: 0
}, E = {
	rank: "normal",
	speed: 2.6,
	radius: .34,
	detectRange: 6,
	leashRange: 12,
	attackCooldown: 1.5,
	basic: t(1.1, .48),
	knockback: .12,
	evasion: .03
}, le = {
	...E,
	speed: 2.4,
	detectRange: 7.5,
	attackCooldown: 2,
	basic: n(5.8, .62, 9, "enemyArrow")
}, D = {
	rank: "normal",
	speed: 1.9,
	radius: .3,
	detectRange: 7,
	leashRange: 11,
	attackCooldown: 2.2,
	basic: n(5, .6, 5),
	knockback: .15,
	evasion: .08
}, O = {
	rank: "midboss",
	detectRange: 12,
	leashRange: 22,
	knockback: 0,
	evasion: .03
}, k = {
	hp: 9,
	attack: 1.45,
	reward: 15
}, A = {
	hp: 20,
	attack: 1.75,
	reward: 40
}, j = {
	below: .4,
	cooldown: .65
}, M = {
	rabbit: {
		...ce,
		...e(1, { hp: .75 }),
		name: "토끼",
		speed: 3
	},
	hen: {
		...ce,
		...e(3, {
			hp: .8,
			attack: .9
		}),
		name: "닭",
		speed: 2.5,
		attackCooldown: 1.1
	},
	rat: {
		...ce,
		...e(5, { hp: .8 }),
		name: "들쥐",
		speed: 3.2,
		evasion: .05
	},
	pig: {
		...ce,
		...e(7, { hp: 1.25 }),
		name: "돼지",
		speed: 2.3,
		radius: .32,
		knockback: .12
	},
	goat: {
		...ce,
		...e(9, {
			hp: 1.1,
			attack: 1.05
		}),
		name: "염소",
		speed: 2.8,
		radius: .3,
		basic: t(.95, .42)
	},
	fightingCock: {
		...O,
		...e(9, {
			...k,
			hp: 7,
			attack: 1.25
		}),
		name: "싸움닭 대장",
		speed: 3.6,
		radius: .42,
		attackCooldown: 1.1,
		basic: t(1.2, .32, {
			hits: 2,
			rate: .6
		}),
		specials: [x(4, r(5, .6, 9, 1.2))]
	},
	blackGoat: {
		...O,
		...e(12, {
			...A,
			hp: 15,
			attack: 1.4
		}),
		rank: "boss",
		name: "숲의 우두머리 흑염소",
		speed: 3,
		radius: .5,
		attackCooldown: 1.4,
		basic: t(1.4, .45),
		specials: [x(3, r(6, .8, 9, 1.35)), x(5, y(2.4, .9, 1.2))],
		enrage: j
	},
	dhole: {
		...w,
		...e(11, { hp: .95 }),
		name: "들개",
		speed: 3.4,
		radius: .3,
		basic: t(.95, .28),
		attackCooldown: 1.1,
		knockback: .22,
		evasion: .05
	},
	boar: {
		...w,
		...e(13, {
			hp: 1.3,
			attack: 1.05
		}),
		name: "멧돼지",
		speed: 2.7,
		radius: .36,
		attackCooldown: 1.6,
		specials: [x(3, r(4.5, .6, 8))]
	},
	ram: {
		...w,
		...e(15, {
			hp: 1.15,
			attack: 1.1
		}),
		name: "사나운 산양",
		speed: 2.9,
		basic: t(1, .42),
		attackCooldown: 1.5,
		specials: [x(4, r(4, .55, 8.5))]
	},
	horse: {
		...w,
		...e(17, { hp: 1.35 }),
		name: "야생마",
		speed: 3.9,
		radius: .4,
		basic: t(1.2, .5),
		attackCooldown: 1.7,
		knockback: .08,
		specials: [x(4, r(5, .5, 10, 1.3))]
	},
	bull: {
		...w,
		...e(19, {
			hp: 1.7,
			attack: 1.2
		}),
		name: "황소",
		speed: 2.4,
		radius: .44,
		basic: t(1.25, .6),
		attackCooldown: 1.9,
		knockback: 0,
		specials: [x(3, r(5, .8, 8.5, 1.5))]
	},
	madBeast: {
		...O,
		...e(19, {
			...k,
			hp: 9
		}),
		name: "광폭한 멧돼지",
		speed: 3.6,
		radius: .5,
		attackCooldown: 1,
		basic: t(1.35, .32),
		specials: [x(3, r(6, .7, 10)), x(5, y(2.2, .8, 1.3))]
	},
	bullKing: {
		...O,
		...e(22, A),
		rank: "boss",
		name: "들판의 우왕",
		speed: 2.8,
		radius: .62,
		attackCooldown: 1.5,
		basic: t(1.8, .6),
		specials: [x(3, r(7, .9, 10, 1.6)), x(4, y(3.2, 1.1, 1.4, { slow: S }))],
		enrage: j,
		heavy: !0
	},
	fox: {
		...w,
		...e(21, { hp: .9 }),
		name: "여우",
		speed: 3.9,
		radius: .28,
		evasion: .09,
		basic: t(.95, .26),
		attackCooldown: 1.1
	},
	wildcat: {
		...w,
		...e(23, {
			hp: .95,
			attack: .95
		}),
		name: "삵",
		speed: 3.8,
		radius: .28,
		evasion: .08,
		basic: t(.95, .28, {
			hits: 2,
			rate: .62
		}),
		stealth: !0
	},
	lynx: {
		...w,
		...e(25, { hp: 1.1 }),
		name: "시라소니",
		speed: 3.7,
		stealth: !0,
		basic: t(1, .3),
		specials: [x(3, r(4, .35, 10, 1.3))]
	},
	leopard: {
		...w,
		...e(27, {
			hp: 1.2,
			attack: 1.1
		}),
		name: "표범",
		speed: 4,
		radius: .34,
		stealth: !0,
		basic: t(1.05, .3, {
			hits: 2,
			rate: .65
		}),
		specials: [x(4, r(4.5, .35, 11, 1.3))]
	},
	eagle: {
		...w,
		...e(29, {
			hp: 1,
			attack: 1.15
		}),
		name: "독수리",
		speed: 4.2,
		radius: .32,
		detectRange: 7.5,
		evasion: .12,
		basic: t(1, .34),
		attackCooldown: 1.6,
		specials: [x(2, r(5.5, .45, 12, 1.35))]
	},
	eagleKing: {
		...O,
		...e(29, {
			...k,
			hp: 8
		}),
		name: "검독수리 왕",
		speed: 4,
		radius: .5,
		attackCooldown: 1.3,
		evasion: .08,
		basic: t(1.4, .34, {
			hits: 2,
			rate: .65
		}),
		specials: [x(3, r(7, .55, 13, 1.4))]
	},
	leopardLord: {
		...O,
		...e(32, {
			...A,
			hp: 18
		}),
		rank: "boss",
		name: "안개 표범의 군주",
		speed: 4.1,
		radius: .55,
		attackCooldown: 1.3,
		stealth: !0,
		basic: t(1.6, .34, {
			hits: 3,
			rate: .55
		}),
		specials: [x(3, r(7, .55, 12, 1.4)), x(4, b(8))],
		enrage: j
	},
	wolf: {
		...w,
		...e(31, {
			hp: 1,
			attack: 1.05
		}),
		name: "늑대",
		speed: 3.7,
		basic: t(1, .3)
	},
	panther: {
		...w,
		...e(33, {
			hp: 1.05,
			attack: 1.15
		}),
		name: "흑표범",
		speed: 4,
		stealth: !0,
		basic: t(1.05, .3, {
			hits: 2,
			rate: .65
		})
	},
	bear: {
		...w,
		...e(35, {
			hp: 1.8,
			attack: 1.25
		}),
		name: "곰",
		speed: 2.6,
		radius: .46,
		knockback: 0,
		basic: t(1.3, .6),
		attackCooldown: 1.8,
		specials: [x(4, y(2.4, .8, .8, {
			roar: !0,
			slow: S
		}))]
	},
	tigerling: {
		...w,
		...e(37, {
			hp: 1.4,
			attack: 1.2
		}),
		name: "호랑이",
		speed: 3.6,
		radius: .4,
		basic: t(1.15, .4),
		specials: [x(3, r(5, .5, 10))]
	},
	whiteTiger: {
		...w,
		...e(39, {
			hp: 1.5,
			attack: 1.25
		}),
		name: "백호",
		speed: 3.7,
		radius: .42,
		basic: t(1.2, .4),
		specials: [x(3, r(5, .5, 10)), x(5, y(2.6, .8, .8, {
			roar: !0,
			slow: S
		}))]
	},
	alphaWolf: {
		...O,
		...e(39, {
			...k,
			hp: 9
		}),
		name: "흑랑 우두머리",
		speed: 4,
		radius: .5,
		attackCooldown: 1.1,
		basic: t(1.5, .34, {
			hits: 2,
			rate: .7
		}),
		specials: [x(3, r(6, .55, 11)), x(5, y(3.4, .9, .7, {
			roar: !0,
			slow: S
		}))]
	},
	sangun: {
		...O,
		...e(42, A),
		rank: "boss",
		name: "산군",
		speed: 3.6,
		radius: .55,
		attackCooldown: 1.5,
		basic: t(1.7, .5),
		specials: [
			x(3, t(2.2, .9, { rate: 1.5 })),
			x(4, y(4, 1, .9, {
				roar: !0,
				slow: {
					rate: .5,
					sec: 2.5
				}
			})),
			x(5, r(7, .6, 12, 1.5))
		],
		enrage: j
	},
	bandit: {
		...E,
		...e(41, { hp: 1.15 }),
		name: "산적"
	},
	thief: {
		...E,
		...e(43, { hp: .95 }),
		name: "도적",
		speed: 3.3,
		evasion: .08,
		attackCooldown: 1.2,
		basic: t(1, .34, {
			hits: 2,
			rate: .6
		})
	},
	banditArcher: {
		...le,
		...e(45, { hp: .9 }),
		name: "산적 궁수"
	},
	thiefAssassin: {
		...E,
		...e(47, {
			hp: 1,
			attack: 1.2
		}),
		name: "도적 자객",
		speed: 3.5,
		stealth: !0,
		evasion: .1,
		basic: t(1, .32, { poison: {
			rate: .06,
			sec: 4
		} }),
		specials: [x(3, b(5))]
	},
	campGuard: {
		...E,
		...e(49, {
			hp: 1.6,
			attack: 1.15,
			defense: 1.3
		}),
		name: "산채 무사",
		speed: 2.3,
		radius: .4,
		knockback: 0,
		basic: t(1.5, .6),
		attackCooldown: 1.7
	},
	banditChief: {
		...O,
		...e(49, {
			...k,
			hp: 10
		}),
		name: "산채 두목",
		speed: 2.9,
		radius: .48,
		attackCooldown: 1.4,
		basic: t(1.6, .5),
		specials: [x(3, y(2.8, .9, 1.35)), x(4, r(5.5, .7, 9))]
	},
	banditKing: {
		...O,
		...e(52, A),
		rank: "boss",
		name: "녹림 총두령",
		speed: 3,
		radius: .58,
		attackCooldown: 1.4,
		basic: t(1.9, .5, {
			hits: 2,
			rate: .7
		}),
		specials: [
			x(3, y(3.4, 1, 1.4)),
			x(4, n(7, .8, 9, "enemyArrow", {
				count: 5,
				spread: .2,
				rate: .8
			})),
			x(5, r(7, .7, 10))
		],
		enrage: j,
		heavy: !0
	},
	wakoSoldier: {
		...E,
		...e(51, { hp: 1.15 }),
		name: "왜구 병사",
		basic: t(1.6, .5)
	},
	wakoArcher: {
		...le,
		...e(53, { hp: .9 }),
		name: "왜구 궁수"
	},
	ninja: {
		...le,
		...e(55, {
			hp: .9,
			attack: .95
		}),
		name: "닌자",
		speed: 3.5,
		stealth: !0,
		evasion: .12,
		attackCooldown: 1.7,
		basic: n(5, .36, 10, "shuriken", {
			count: 3,
			spread: .18,
			rate: .6
		}),
		specials: [x(4, b(6))]
	},
	armedAssassin: {
		...E,
		...e(56, {
			hp: 1.05,
			attack: 1.2
		}),
		name: "무장 자객",
		speed: 3.6,
		stealth: !0,
		evasion: .08,
		basic: t(1.05, .32, {
			hits: 2,
			rate: .7
		})
	},
	wakoMonk: {
		...E,
		...e(58, {
			hp: 1.35,
			attack: 1.1
		}),
		name: "일본 승려",
		speed: 2.4,
		basic: t(1.6, .6),
		attackCooldown: 1.8,
		specials: [x(3, y(2.4, .8, 1.1))]
	},
	samurai: {
		...E,
		...e(59, {
			hp: 1.6,
			attack: 1.25,
			defense: 1.3
		}),
		name: "일본 무사",
		radius: .4,
		knockback: 0,
		basic: t(1.4, .5),
		specials: [x(3, r(4.5, .6, 10))]
	},
	wakoCaptain: {
		...O,
		...e(59, {
			...k,
			hp: 10
		}),
		name: "왜구 대장",
		speed: 3,
		radius: .5,
		attackCooldown: 1.3,
		basic: t(1.7, .45, {
			hits: 2,
			rate: .68
		}),
		specials: [x(3, r(6, .6, 11)), x(4, n(7, .7, 9, "enemyArrow", {
			count: 3,
			spread: .22,
			rate: .85
		}))]
	},
	wakoWarlord: {
		...O,
		...e(62, A),
		rank: "boss",
		name: "침략군 적장",
		speed: 3.1,
		radius: .6,
		attackCooldown: 1.4,
		basic: t(2, .48, {
			hits: 2,
			rate: .72
		}),
		specials: [
			x(3, r(7, .6, 12)),
			x(4, y(3.6, 1, 1.4)),
			x(5, n(7.5, .8, 9, "enemyArrow", {
				count: 7,
				spread: .2,
				rate: .75
			}))
		],
		enrage: j,
		heavy: !0
	},
	wraith: {
		...D,
		...e(61, { hp: .9 }),
		name: "원혼"
	},
	eggGhost: {
		...D,
		...e(63, {
			hp: 1.1,
			attack: 1.05
		}),
		name: "달걀귀신",
		speed: 2.6,
		basic: t(1.1, .5, { curse: C }),
		attackCooldown: 1.7,
		detectRange: 6,
		specials: [x(4, b(6))]
	},
	maidenGhost: {
		...D,
		...e(65, { hp: 1 }),
		name: "처녀귀신",
		speed: 2.2,
		basic: n(5.2, .6, 5.5, "ghostFire", { slow: S })
	},
	nightThief: {
		...T,
		...e(67, {
			hp: 1.05,
			attack: 1.05
		}),
		name: "야광귀",
		speed: 3.6,
		radius: .32,
		evasion: .1,
		stealth: !0,
		basic: t(1, .32),
		attackCooldown: 1.2
	},
	tombGuard: {
		...T,
		...e(69, {
			hp: 1.7,
			attack: 1.2,
			defense: 1.3
		}),
		name: "무덤 호위",
		speed: 2.2,
		basic: t(1.5, .65)
	},
	wraithElder: {
		...O,
		...e(69, k),
		name: "원혼의 우두머리",
		speed: 2.4,
		radius: .42,
		attackCooldown: 1.7,
		basic: n(6, .55, 6),
		specials: [x(3, n(6.5, .9, 5, "ghostFire", {
			count: 5,
			spread: .32,
			rate: .9
		})), x(4, b(8))]
	},
	ruinGuardian: {
		...O,
		...e(72, A),
		rank: "boss",
		name: "묘역의 수호령",
		speed: 2.5,
		radius: .62,
		attackCooldown: 1.7,
		basic: t(1.9, .65),
		specials: [x(3, y(4.2, 1.3, 1.6)), x(4, r(6, .9, 9))],
		enrage: j,
		heavy: !0
	},
	shade: {
		...D,
		...e(71, { hp: .95 }),
		name: "망령",
		speed: 2.2,
		evasion: .12
	},
	centipede: {
		...w,
		...e(73, {
			attack: .9,
			hp: 1.1
		}),
		name: "원념 지네",
		speed: 2.8,
		basic: t(1.1, .4, { poison: {
			rate: .08,
			sec: 4
		} }),
		attackCooldown: 1.6
	},
	tigerSlave: {
		...D,
		...e(75, {
			hp: 1.05,
			attack: 1.05
		}),
		name: "창귀",
		speed: 2.8,
		basic: t(1.1, .4, { curse: C }),
		attackCooldown: 1.5,
		specials: [x(3, b(6))]
	},
	mountainGhost: {
		...T,
		...e(77, {
			hp: 1.5,
			attack: 1.2
		}),
		name: "산귀",
		speed: 2.5,
		basic: t(1.3, .65, { poison: {
			rate: .06,
			sec: 4
		} })
	},
	geuseundae: {
		...D,
		...e(79, {
			hp: 1.35,
			attack: 1.15
		}),
		name: "그슨대",
		speed: 2,
		basic: n(5.5, .7, 5, "soulFire", { curse: C })
	},
	miasmaGhost: {
		...O,
		...e(79, {
			...k,
			attack: 1.3
		}),
		name: "독안개 산귀",
		speed: 2.7,
		radius: .5,
		attackCooldown: 1.6,
		basic: t(1.5, .55, { poison: {
			rate: .1,
			sec: 5
		} }),
		specials: [x(3, n(6, .9, 4.5, "venom", {
			count: 3,
			spread: .4,
			rate: .7,
			poison: {
				rate: .12,
				sec: 6
			}
		}))]
	},
	imugi: {
		...O,
		...e(82, A),
		rank: "boss",
		name: "계곡의 이무기",
		speed: 3,
		radius: .6,
		attackCooldown: 1.5,
		basic: t(1.8, .5, { poison: {
			rate: .08,
			sec: 4
		} }),
		specials: [
			x(3, n(7, .9, 5, "venom", {
				count: 7,
				spread: .3,
				rate: .7,
				poison: {
					rate: .1,
					sec: 5
				}
			})),
			x(4, r(7, .7, 11)),
			x(5, y(4, 1.2, 1.4))
		],
		enrage: j
	},
	dokkaebi: {
		...T,
		...e(81, {
			hp: 1.5,
			attack: 1.25
		}),
		name: "도깨비",
		speed: 2.4,
		heavy: !0
	},
	darkling: {
		...D,
		...e(83, {
			hp: 1.15,
			attack: 1.1
		}),
		name: "어둑시니",
		speed: 2.4,
		stealth: !0,
		basic: t(1.2, .5, { slow: S }),
		attackCooldown: 1.6
	},
	gumiho: {
		...w,
		...e(85, {
			hp: 1.15,
			attack: 1.1
		}),
		name: "구미호",
		speed: 3.8,
		evasion: .12,
		basic: n(5, .45, 7, "soulFire", { rate: .9 }),
		attackCooldown: 1.7,
		specials: [x(3, b(7))]
	},
	demon: {
		...T,
		...e(87, {
			hp: 1.5,
			attack: 1.25
		}),
		name: "악귀",
		speed: 2.7,
		basic: t(1.3, .6, { curse: C })
	},
	dueoksini: {
		...T,
		...e(89, {
			hp: 1.9,
			attack: 1.35
		}),
		name: "두억시니",
		speed: 2.3,
		radius: .48,
		knockback: 0,
		heavy: !0,
		specials: [x(3, y(2.4, .9, 1.2, { slow: S }))]
	},
	elderFox: {
		...O,
		...e(89, {
			...k,
			hp: 9
		}),
		name: "천년 구미호",
		speed: 3.9,
		radius: .48,
		attackCooldown: 1.4,
		evasion: .08,
		basic: n(6, .45, 7.5, "soulFire", {
			count: 3,
			spread: .25,
			rate: .8
		}),
		specials: [x(3, b(9)), x(4, n(7, .9, 5, "soulFire", {
			count: 9,
			spread: .7,
			rate: .8,
			curse: C
		}))]
	},
	dokkaebiKing: {
		...O,
		...e(92, A),
		rank: "boss",
		name: "도깨비 대왕",
		speed: 2.8,
		radius: .64,
		attackCooldown: 1.5,
		basic: t(2, .6),
		specials: [
			x(3, y(4.2, 1.2, 1.6, { slow: S })),
			x(4, b(9)),
			x(5, n(7, 1, 5, "ghostFire", {
				count: 10,
				spread: .63,
				rate: .85
			}))
		],
		enrage: j,
		heavy: !0
	},
	specter: {
		...D,
		...e(91, {
			hp: 1,
			attack: 1.05
		}),
		name: "원귀",
		speed: 2.4,
		evasion: .1,
		basic: n(5.4, .55, 5.5, "soulFire")
	},
	fiend: {
		...w,
		...e(93, {
			hp: 1.15,
			attack: 1.15
		}),
		name: "지옥견",
		speed: 3.8,
		basic: t(1.05, .3),
		specials: [x(3, r(5, .4, 11))]
	},
	reaper: {
		...D,
		...e(95, {
			hp: 1.25,
			attack: 1.2
		}),
		name: "저승사자",
		speed: 2.6,
		basic: n(5.6, .6, 6, "soulFire", { curse: C }),
		specials: [x(3, b(7))]
	},
	rakshasa: {
		...T,
		...e(97, {
			hp: 1.55,
			attack: 1.3
		}),
		name: "나찰",
		speed: 2.9,
		basic: t(1.4, .55),
		specials: [x(4, r(4.5, .6, 9))]
	},
	guardian: {
		...T,
		...e(99, {
			hp: 1.9,
			attack: 1.25,
			defense: 1.5
		}),
		name: "명부 수호령",
		speed: 2,
		radius: .45,
		knockback: 0,
		heavy: !0
	},
	rakshasaKing: {
		...O,
		...e(99, {
			...k,
			hp: 10
		}),
		name: "나찰왕",
		speed: 3,
		radius: .55,
		attackCooldown: 1.6,
		basic: t(1.6, .55),
		specials: [x(3, y(3.4, 1.1, 1.4)), x(4, r(6, .7, 10))]
	},
	wraithLord: {
		...O,
		...e(102, A),
		rank: "boss",
		name: "원귀의 군주",
		speed: 2.7,
		radius: .5,
		attackCooldown: 1.5,
		basic: n(6.5, .5, 6.5, "soulFire", {
			count: 3,
			spread: .22
		}),
		specials: [
			x(3, n(7, 1.1, 4.5, "soulFire", {
				count: 12,
				spread: Math.PI / 6,
				rate: .9,
				curse: C
			})),
			x(4, b(9)),
			x(5, y(4.2, 1.2, 1.5, { slow: S }))
		],
		enrage: j
	}
}, ue = 50, de = 120;
function et(e, t) {
	let n = Math.max(0, t - e - ue), r = Math.max(0, e - t - de);
	return {
		dealt: Math.max(.3, 1 - n * .005),
		taken: Math.min(1.6, 1 + n * .004),
		exp: Math.max(.1, 1 - r * .006)
	};
}
var N = [
	{
		id: "forest",
		name: "작은 동물의 숲",
		level: [1, 100],
		description: "햇살이 드는 숲과 풀밭. 토끼와 닭, 염소 같은 작은 짐승이 논밭을 망친다.",
		monsters: [
			{
				type: "rabbit",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "hen",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "rat",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "pig",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "goat",
				weight: 5,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 30,
			pack: 4,
			respawnSec: 11,
			near: 12
		},
		midBoss: {
			type: "fightingCock",
			chance: .05,
			minKills: 20,
			cooldownSec: 120,
			omen: "숲 속에서 날카로운 홰치는 소리가 들립니다."
		},
		lord: {
			type: "blackGoat",
			midBossKills: 3,
			omen: "검은 뿔이 나무를 부러뜨리며 다가옵니다."
		},
		terrain: {
			seed: 1920,
			entrance: {
				x: 40.5,
				y: 75.5
			},
			exit: {
				x: 40.5,
				y: 4.5
			},
			lanes: [{
				axis: "y",
				at: 40,
				amp: 2,
				period: 7,
				phase: -18,
				half: 1.3,
				from: 3,
				to: 77
			}, {
				axis: "x",
				at: 24,
				amp: 3,
				period: 8,
				half: 1,
				from: 8,
				to: 72
			}],
			streams: [{
				at: 47,
				amp: 3,
				period: 6,
				phase: -18,
				half: 1.4,
				from: 0,
				to: 80,
				crossings: [
					{
						from: 37,
						to: 39,
						kind: "bridge"
					},
					{
						from: 27,
						to: 28,
						kind: "ford"
					},
					{
						from: 58,
						to: 59,
						kind: "ford"
					}
				]
			}],
			yards: [],
			ridges: [{
				axis: "x",
				at: 34,
				from: 6,
				to: 20
			}],
			buildings: [
				{
					type: "pavilion",
					tx: 33,
					ty: 41
				},
				{
					type: "hut",
					tx: 48,
					ty: 31
				},
				{
					type: "pavilion",
					tx: 60,
					ty: 63
				}
			],
			landmarks: [
				[
					"jangseung",
					38,
					35
				],
				[
					"jangseung",
					43,
					35
				],
				[
					"cairn",
					44,
					41
				],
				[
					"lantern",
					36,
					42
				],
				[
					"jangseung",
					38,
					71
				],
				[
					"jangseung",
					43,
					71
				],
				[
					"cairn",
					18,
					22
				],
				[
					"cairn",
					62,
					24
				]
			],
			props: {
				oak: 40,
				maple: 14,
				pine: 20,
				rock: 12,
				stump: 10
			},
			density: [.045, .06],
			edge: {
				oak: 50,
				pine: 38,
				maple: 12
			},
			decor: {
				tuft: 55,
				flower: 31,
				bush: 14
			},
			decorRate: .5
		},
		look: {
			tint: 0xffffff,
			ambient: "leaves",
			sound: "birds",
			map: [
				"#8fb35c",
				"#dcc08a",
				"#4fb0d4",
				"#567a3c"
			]
		}
	},
	{
		id: "field",
		name: "산짐승의 들판",
		level: [101, 200],
		description: "산자락까지 트인 넓은 초원. 멧돼지와 황소가 땅을 울리며 돌진한다.",
		monsters: [
			{
				type: "dhole",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "boar",
				weight: 6,
				depth: [0, .65]
			},
			{
				type: "ram",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "horse",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "bull",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 27,
			pack: 4,
			respawnSec: 11,
			near: 12
		},
		midBoss: {
			type: "madBeast",
			chance: .045,
			minKills: 25,
			cooldownSec: 150,
			omen: "들판의 짐승들이 한쪽으로 달아납니다."
		},
		lord: {
			type: "bullKing",
			midBossKills: 3,
			omen: "땅이 울리고 흙먼지가 하늘을 가립니다."
		},
		terrain: {
			seed: 2711,
			entrance: {
				x: 40.5,
				y: 75.5
			},
			exit: {
				x: 52.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 42,
					amp: 6,
					period: 13,
					half: 1.5,
					from: 36,
					to: 77
				},
				{
					axis: "y",
					at: 50,
					amp: 4,
					period: 11,
					half: 1.5,
					from: 3,
					to: 42
				},
				{
					axis: "x",
					at: 40,
					amp: 4,
					period: 12,
					half: 1.2,
					from: 8,
					to: 72
				},
				{
					axis: "x",
					at: 17,
					amp: 3,
					period: 11,
					half: 1.1,
					from: 10,
					to: 70
				}
			],
			streams: [{
				at: 58,
				amp: 3,
				period: 10,
				half: 1.2,
				from: 0,
				to: 34,
				crossings: [{
					from: 10,
					to: 11,
					kind: "ford"
				}, {
					from: 26,
					to: 27,
					kind: "ford"
				}]
			}],
			yards: [[
				60,
				46,
				66,
				52
			]],
			ridges: [
				{
					axis: "x",
					at: 28,
					from: 8,
					to: 24
				},
				{
					axis: "x",
					at: 66,
					from: 54,
					to: 70
				},
				{
					axis: "y",
					at: 66,
					from: 22,
					to: 34
				}
			],
			buildings: [{
				type: "hut",
				tx: 63,
				ty: 49
			}, {
				type: "pavilion",
				tx: 18,
				ty: 47
			}],
			landmarks: [
				[
					"jangseung",
					37,
					70
				],
				[
					"jangseung",
					46,
					70
				],
				[
					"cairn",
					22,
					14
				],
				[
					"cairn",
					58,
					14
				],
				[
					"cairn",
					30,
					44
				],
				[
					"well",
					59,
					45
				]
			],
			props: {
				rock: 34,
				oak: 22,
				stump: 12,
				maple: 10,
				pine: 14
			},
			density: [.014, .035],
			edge: {
				oak: 60,
				pine: 40
			},
			decor: {
				tuft: 66,
				flower: 18,
				reed: 10,
				bush: 6
			},
			decorRate: .72
		},
		look: {
			tint: 0xfff4dc,
			ambient: "leaves",
			sound: "plain",
			map: [
				"#a8ad5c",
				"#d8bd86",
				"#5fb0c4",
				"#6b7a3c"
			]
		}
	},
	{
		id: "valley",
		name: "중소형 맹수의 계곡",
		level: [201, 300],
		description: "바위산 사이로 안개가 고인 계곡. 날랜 맹수가 바위 뒤에 숨어 기습한다.",
		monsters: [
			{
				type: "fox",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "wildcat",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "lynx",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "leopard",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "eagle",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 26,
			pack: 4,
			respawnSec: 12,
			near: 11
		},
		midBoss: {
			type: "eagleKing",
			chance: .045,
			minKills: 25,
			cooldownSec: 150,
			omen: "절벽 위에서 거대한 그림자가 내려옵니다."
		},
		lord: {
			type: "leopardLord",
			midBossKills: 3,
			omen: "안개 속에서 두 눈이 번뜩입니다."
		},
		terrain: {
			seed: 3307,
			entrance: {
				x: 34.5,
				y: 75.5
			},
			exit: {
				x: 46.5,
				y: 4.5
			},
			lanes: [{
				axis: "y",
				at: 38,
				amp: 7,
				period: 11,
				half: 1.2,
				from: 3,
				to: 77
			}],
			streams: [{
				at: 56,
				amp: 4,
				period: 9,
				half: 2.2,
				from: 0,
				to: 80,
				crossings: [
					{
						from: 34,
						to: 36,
						kind: "bridge"
					},
					{
						from: 14,
						to: 15,
						kind: "ford"
					},
					{
						from: 62,
						to: 63,
						kind: "ford"
					}
				]
			}, {
				at: 27,
				amp: 4.5,
				period: 10,
				phase: 6,
				half: 2.2,
				from: 0,
				to: 80,
				crossings: [
					{
						from: 44,
						to: 46,
						kind: "bridge"
					},
					{
						from: 18,
						to: 19,
						kind: "ford"
					},
					{
						from: 66,
						to: 67,
						kind: "ford"
					}
				]
			}],
			yards: [],
			ridges: [
				{
					axis: "y",
					at: 24,
					from: 34,
					to: 46
				},
				{
					axis: "y",
					at: 58,
					from: 34,
					to: 48
				},
				{
					axis: "x",
					at: 68,
					from: 46,
					to: 66
				},
				{
					axis: "x",
					at: 14,
					from: 12,
					to: 32
				},
				{
					axis: "y",
					at: 62,
					from: 8,
					to: 18
				}
			],
			buildings: [{
				type: "pavilion",
				tx: 48,
				ty: 41
			}],
			landmarks: [
				[
					"cairn",
					31,
					71
				],
				[
					"cairn",
					38,
					71
				],
				[
					"cairn",
					50,
					8
				],
				[
					"lantern",
					45,
					44
				],
				[
					"jangseung",
					42,
					8
				]
			],
			props: {
				rock: 42,
				pine: 32,
				stump: 6,
				deadtree: 10,
				oak: 10
			},
			density: [.075, .07],
			edge: {
				pine: 80,
				oak: 20
			},
			decor: {
				tuft: 40,
				reed: 34,
				bush: 18,
				flower: 8
			},
			decorRate: .6
		},
		look: {
			tint: 0xc4dcd8,
			ambient: "mist",
			sound: "gorge",
			map: [
				"#6f9a80",
				"#b9b48c",
				"#4a9db4",
				"#3f6652"
			],
			veil: {
				color: 0xbfd8d8,
				alpha: .07
			}
		}
	},
	{
		id: "blackwood",
		name: "대형 맹수의 검은 숲",
		level: [301, 400],
		description: "한낮에도 빛이 들지 않는 험한 산. 포효 소리에 발이 굳는다.",
		monsters: [
			{
				type: "wolf",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "panther",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "bear",
				weight: 4,
				depth: [.2, .85]
			},
			{
				type: "tigerling",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "whiteTiger",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 26,
			pack: 4,
			respawnSec: 12,
			near: 11
		},
		midBoss: {
			type: "alphaWolf",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "늑대 떼의 울음이 사방에서 겹쳐 들립니다."
		},
		lord: {
			type: "sangun",
			midBossKills: 3,
			omen: "검은 숲 깊은 곳에서 산군이 몸을 일으킵니다."
		},
		terrain: {
			seed: 4159,
			entrance: {
				x: 30.5,
				y: 75.5
			},
			exit: {
				x: 50.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 32,
					amp: 4,
					period: 8,
					half: 1.1,
					from: 38,
					to: 77
				},
				{
					axis: "y",
					at: 49,
					amp: 4,
					period: 9,
					half: 1.1,
					from: 3,
					to: 44
				},
				{
					axis: "x",
					at: 41,
					amp: 3,
					period: 7,
					half: 1.1,
					from: 10,
					to: 70
				},
				{
					axis: "x",
					at: 18,
					amp: 3,
					period: 8,
					half: 1,
					from: 14,
					to: 66
				},
				{
					axis: "x",
					at: 62,
					amp: 3,
					period: 8,
					half: 1,
					from: 14,
					to: 66
				}
			],
			streams: [],
			yards: [[
				36,
				12,
				44,
				18
			]],
			ridges: [{
				axis: "y",
				at: 60,
				from: 48,
				to: 58
			}, {
				axis: "x",
				at: 30,
				from: 12,
				to: 28
			}],
			buildings: [{
				type: "ruin",
				tx: 40,
				ty: 14
			}],
			landmarks: [
				[
					"jangseung",
					27,
					70
				],
				[
					"jangseung",
					34,
					70
				],
				[
					"cairn",
					36,
					20
				],
				[
					"cairn",
					45,
					20
				],
				[
					"cairn",
					60,
					38
				],
				[
					"tomb",
					16,
					58
				],
				[
					"tomb",
					18,
					60
				],
				[
					"lantern",
					42,
					38
				]
			],
			props: {
				pine: 46,
				deadtree: 22,
				oak: 14,
				rock: 10,
				stump: 8
			},
			density: [.12, .1],
			edge: {
				pine: 78,
				deadtree: 22
			},
			decor: {
				tuft: 60,
				bush: 36,
				flower: 4
			},
			decorRate: .4
		},
		look: {
			tint: 9278388,
			ambient: "fireflies",
			sound: "night",
			map: [
				"#4a5a4c",
				"#8d7f66",
				"#3d6a7c",
				"#2c3a30"
			]
		}
	},
	{
		id: "stronghold",
		name: "산적과 도적의 산채",
		level: [401, 500],
		description: "목책과 감시탑을 두른 산속 소굴. 칼과 화살이 함께 날아든다.",
		monsters: [
			{
				type: "bandit",
				weight: 6,
				depth: [0, .6]
			},
			{
				type: "thief",
				weight: 5,
				depth: [0, .8]
			},
			{
				type: "banditArcher",
				weight: 4,
				depth: [.15, 1]
			},
			{
				type: "thiefAssassin",
				weight: 4,
				depth: [.4, 1]
			},
			{
				type: "campGuard",
				weight: 4,
				depth: [.5, 1]
			}
		],
		spawn: {
			areas: 27,
			pack: 4,
			respawnSec: 12,
			near: 11
		},
		midBoss: {
			type: "banditChief",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "산채의 북이 울리고 두목이 칼을 빼 듭니다."
		},
		lord: {
			type: "banditKing",
			midBossKills: 3,
			omen: "목책 너머에서 총두령의 호령이 터집니다."
		},
		terrain: {
			seed: 5003,
			entrance: {
				x: 40.5,
				y: 75.5
			},
			exit: {
				x: 40.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 40,
					amp: 2,
					period: 11,
					half: 1.7,
					from: 3,
					to: 77
				},
				{
					axis: "x",
					at: 40,
					amp: 1.5,
					period: 10,
					half: 1.5,
					from: 8,
					to: 72
				},
				{
					axis: "x",
					at: 60,
					amp: 2,
					period: 9,
					half: 1.1,
					from: 12,
					to: 68
				},
				{
					axis: "x",
					at: 19,
					amp: 1.5,
					period: 9,
					half: 1.2,
					from: 12,
					to: 68
				},
				{
					axis: "y",
					at: 18,
					amp: 1.5,
					period: 9,
					half: 1.1,
					from: 18,
					to: 62
				},
				{
					axis: "y",
					at: 62,
					amp: 1.5,
					period: 9,
					half: 1.1,
					from: 18,
					to: 62
				}
			],
			streams: [],
			ridges: [
				{
					axis: "x",
					at: 52,
					from: 20,
					to: 58,
					kind: "palisade"
				},
				{
					axis: "x",
					at: 28,
					from: 24,
					to: 56,
					kind: "palisade"
				},
				{
					axis: "y",
					at: 26,
					from: 30,
					to: 50,
					kind: "palisade"
				},
				{
					axis: "y",
					at: 54,
					from: 30,
					to: 50,
					kind: "palisade"
				},
				{
					axis: "x",
					at: 11,
					from: 14,
					to: 34,
					kind: "palisade"
				},
				{
					axis: "x",
					at: 11,
					from: 46,
					to: 66,
					kind: "palisade"
				},
				{
					axis: "y",
					at: 9,
					from: 24,
					to: 38
				},
				{
					axis: "y",
					at: 71,
					from: 44,
					to: 58
				}
			],
			yards: [
				[
					30,
					32,
					50,
					48
				],
				[
					14,
					14,
					24,
					23
				],
				[
					56,
					14,
					66,
					23
				],
				[
					13,
					55,
					23,
					64
				],
				[
					57,
					55,
					67,
					64
				]
			],
			buildings: [
				{
					type: "watchtower",
					tx: 29,
					ty: 49
				},
				{
					type: "watchtower",
					tx: 51,
					ty: 49
				},
				{
					type: "watchtower",
					tx: 29,
					ty: 31
				},
				{
					type: "watchtower",
					tx: 51,
					ty: 31
				},
				{
					type: "hut",
					tx: 34,
					ty: 35
				},
				{
					type: "hut",
					tx: 46,
					ty: 35
				},
				{
					type: "tent",
					tx: 34,
					ty: 45
				},
				{
					type: "tent",
					tx: 47,
					ty: 45
				},
				{
					type: "tent",
					tx: 16,
					ty: 16
				},
				{
					type: "hut",
					tx: 60,
					ty: 16
				},
				{
					type: "ruin",
					tx: 16,
					ty: 57
				},
				{
					type: "tent",
					tx: 64,
					ty: 57
				},
				{
					type: "watchtower",
					tx: 35,
					ty: 66
				},
				{
					type: "watchtower",
					tx: 46,
					ty: 14
				}
			],
			landmarks: [
				[
					"brazier",
					37,
					50
				],
				[
					"brazier",
					44,
					50
				],
				[
					"brazier",
					37,
					31
				],
				[
					"brazier",
					44,
					31
				],
				[
					"brazier",
					21,
					20
				],
				[
					"brazier",
					59,
					21
				],
				[
					"brazier",
					20,
					60
				],
				[
					"brazier",
					60,
					61
				],
				[
					"crate",
					37,
					37
				],
				[
					"crate",
					43,
					44
				],
				[
					"crate",
					31,
					40
				],
				[
					"crate",
					22,
					17
				],
				[
					"crate",
					64,
					20
				],
				[
					"crate",
					58,
					57
				],
				[
					"crate",
					21,
					62
				],
				[
					"well",
					49,
					40
				]
			],
			props: {
				pine: 34,
				rock: 24,
				stump: 20,
				deadtree: 12,
				crate: 4
			},
			density: [.05, .05],
			edge: {
				pine: 82,
				deadtree: 18
			},
			decor: {
				tuft: 64,
				bush: 28,
				flower: 8
			},
			decorRate: .42
		},
		look: {
			tint: 0xe8d2b8,
			ambient: "ash",
			sound: "camp",
			map: [
				"#857a52",
				"#c9a878",
				"#5c8f9c",
				"#4f5a36"
			]
		}
	},
	{
		id: "coast",
		name: "왜구와 해안의 침략자",
		level: [501, 600],
		description: "불탄 어촌과 폐항구. 바다를 건너온 왜구가 마을을 짓밟고 침략 거점을 세웠다.",
		monsters: [
			{
				type: "wakoSoldier",
				weight: 6,
				depth: [0, .7]
			},
			{
				type: "wakoArcher",
				weight: 5,
				depth: [0, .85]
			},
			{
				type: "ninja",
				weight: 4,
				depth: [.2, 1]
			},
			{
				type: "armedAssassin",
				weight: 4,
				depth: [.35, 1]
			},
			{
				type: "wakoMonk",
				weight: 3,
				depth: [.45, 1]
			},
			{
				type: "samurai",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 26,
			pack: 4,
			respawnSec: 12,
			near: 11
		},
		midBoss: {
			type: "wakoCaptain",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "왜선에서 내린 대장이 마을로 다가옵니다."
		},
		lord: {
			type: "wakoWarlord",
			midBossKills: 3,
			omen: "침략군의 적장이 직접 칼을 들었습니다. 물리치십시오."
		},
		terrain: {
			seed: 6121,
			entrance: {
				x: 30.5,
				y: 75.5
			},
			exit: {
				x: 34.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 32,
					amp: 4,
					period: 11,
					half: 1.4,
					from: 3,
					to: 77
				},
				{
					axis: "x",
					at: 60,
					amp: 2,
					period: 9,
					half: 1.2,
					from: 8,
					to: 60
				},
				{
					axis: "x",
					at: 40,
					amp: 2,
					period: 9,
					half: 1.3,
					from: 8,
					to: 61
				},
				{
					axis: "x",
					at: 20,
					amp: 2,
					period: 9,
					half: 1.2,
					from: 8,
					to: 58
				},
				{
					axis: "y",
					at: 54,
					amp: 2,
					period: 8,
					half: 1.8,
					from: 10,
					to: 70
				}
			],
			streams: [{
				axis: "y",
				at: 76,
				amp: 3,
				period: 9,
				half: 14,
				from: 0,
				to: 80,
				crossings: []
			}],
			ridges: [
				{
					axis: "x",
					at: 30,
					from: 40,
					to: 52,
					kind: "palisade"
				},
				{
					axis: "x",
					at: 50,
					from: 40,
					to: 52,
					kind: "palisade"
				},
				{
					axis: "y",
					at: 12,
					from: 28,
					to: 36
				},
				{
					axis: "x",
					at: 68,
					from: 8,
					to: 22
				}
			],
			yards: [
				[
					40,
					33,
					50,
					47
				],
				[
					14,
					44,
					26,
					54
				],
				[
					14,
					10,
					26,
					18
				],
				[
					40,
					62,
					50,
					69
				]
			],
			buildings: [
				{
					type: "hut",
					tx: 17,
					ty: 47
				},
				{
					type: "hut",
					tx: 23,
					ty: 52
				},
				{
					type: "ruin",
					tx: 17,
					ty: 13
				},
				{
					type: "hut",
					tx: 24,
					ty: 15
				},
				{
					type: "tent",
					tx: 43,
					ty: 35
				},
				{
					type: "tent",
					tx: 48,
					ty: 45
				},
				{
					type: "watchtower",
					tx: 41,
					ty: 45
				},
				{
					type: "watchtower",
					tx: 49,
					ty: 34
				},
				{
					type: "hut",
					tx: 43,
					ty: 65
				},
				{
					type: "ruin",
					tx: 48,
					ty: 15
				},
				{
					type: "ruin",
					tx: 16,
					ty: 28
				},
				{
					type: "tent",
					tx: 20,
					ty: 63
				}
			],
			landmarks: [
				[
					"invaderFlag",
					46,
					32
				],
				[
					"invaderFlag",
					46,
					48
				],
				[
					"invaderFlag",
					51,
					41
				],
				[
					"invaderFlag",
					28,
					66
				],
				[
					"invaderFlag",
					38,
					12
				],
				[
					"invaderFlag",
					56,
					24
				],
				[
					"boat",
					67,
					20
				],
				[
					"boat",
					68,
					38
				],
				[
					"boat",
					66,
					56
				],
				[
					"boat",
					70,
					66
				],
				[
					"boat",
					58,
					62
				],
				[
					"boat",
					59,
					30
				],
				[
					"brazier",
					45,
					38
				],
				[
					"brazier",
					42,
					41
				],
				[
					"brazier",
					57,
					40
				],
				[
					"crate",
					47,
					38
				],
				[
					"crate",
					44,
					47
				],
				[
					"crate",
					57,
					47
				],
				[
					"crate",
					56,
					17
				],
				[
					"crate",
					20,
					50
				],
				[
					"well",
					20,
					45
				],
				[
					"jangseung",
					27,
					70
				]
			],
			props: {
				pine: 40,
				rock: 34,
				stump: 10,
				crate: 6,
				deadtree: 12
			},
			density: [.035, .045],
			edge: { pine: 100 },
			decor: {
				tuft: 52,
				reed: 34,
				bush: 14
			},
			decorRate: .4
		},
		look: {
			tint: 0xe4e6ea,
			ambient: "ash",
			sound: "sea",
			map: [
				"#b0a678",
				"#dcc79a",
				"#3f87ac",
				"#55704a"
			]
		}
	},
	{
		id: "graves",
		name: "원혼의 묘역",
		level: [601, 700],
		description: "돌보는 이 없는 무덤이 끝없이 이어진 묘역. 이름 잃은 원혼이 밤마다 운다.",
		monsters: [
			{
				type: "wraith",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "eggGhost",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "maidenGhost",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "nightThief",
				weight: 4,
				depth: [.4, 1]
			},
			{
				type: "tombGuard",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 25,
			pack: 4,
			respawnSec: 12,
			near: 10
		},
		midBoss: {
			type: "wraithElder",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "무덤마다 울음소리가 새어 나옵니다."
		},
		lord: {
			type: "ruinGuardian",
			midBossKills: 3,
			omen: "묘역 전체가 울리며 잠든 수호령이 눈을 뜹니다."
		},
		terrain: {
			seed: 7207,
			entrance: {
				x: 40.5,
				y: 75.5
			},
			exit: {
				x: 44.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 42,
					amp: 3,
					period: 12,
					half: 1.4,
					from: 3,
					to: 77
				},
				{
					axis: "x",
					at: 58,
					amp: 3,
					period: 10,
					half: 1.1,
					from: 10,
					to: 70
				},
				{
					axis: "x",
					at: 38,
					amp: 3,
					period: 10,
					half: 1.1,
					from: 10,
					to: 70
				},
				{
					axis: "x",
					at: 18,
					amp: 2,
					period: 9,
					half: 1.1,
					from: 12,
					to: 68
				}
			],
			streams: [],
			ridges: [{
				axis: "x",
				at: 47,
				from: 10,
				to: 24
			}, {
				axis: "x",
				at: 28,
				from: 54,
				to: 70
			}],
			yards: [[
				52,
				44,
				62,
				52
			], [
				16,
				24,
				26,
				32
			]],
			buildings: [
				{
					type: "pavilion",
					tx: 57,
					ty: 46
				},
				{
					type: "ruin",
					tx: 20,
					ty: 26
				},
				{
					type: "ruin",
					tx: 60,
					ty: 13
				}
			],
			landmarks: [
				...[
					[14, 64],
					[18, 64],
					[22, 64],
					[14, 68],
					[18, 68],
					[22, 68],
					[56, 62],
					[60, 62],
					[64, 62],
					[56, 66],
					[60, 66],
					[64, 66],
					[54, 34],
					[58, 34],
					[62, 34],
					[14, 42],
					[18, 42],
					[22, 42],
					[26, 10],
					[30, 10],
					[26, 14],
					[30, 14],
					[14, 12],
					[18, 12],
					[66, 20],
					[66, 24]
				].map(([e, t]) => [
					"tomb",
					e,
					t
				]),
				...[
					[16, 66],
					[20, 66],
					[58, 64],
					[62, 64],
					[56, 36],
					[60, 36],
					[16, 44],
					[20, 44],
					[28, 12],
					[16, 14]
				].map(([e, t]) => [
					"stele",
					e,
					t
				]),
				[
					"lantern",
					38,
					66
				],
				[
					"lantern",
					45,
					62
				],
				[
					"lantern",
					39,
					44
				],
				[
					"lantern",
					47,
					34
				],
				[
					"lantern",
					54,
					50
				],
				[
					"lantern",
					38,
					22
				],
				[
					"lantern",
					47,
					12
				],
				[
					"jangseung",
					37,
					71
				],
				[
					"jangseung",
					44,
					71
				]
			],
			props: {
				deadtree: 34,
				pine: 14,
				rock: 16,
				stump: 12,
				tomb: 14,
				stele: 10
			},
			density: [.045, .045],
			edge: {
				deadtree: 45,
				pine: 55
			},
			decor: {
				tuft: 70,
				bush: 16,
				reed: 14
			},
			decorRate: .46
		},
		look: {
			tint: 0xa9adc8,
			ambient: "souls",
			sound: "grave",
			map: [
				"#5f6652",
				"#9b8f78",
				"#3d6a7c",
				"#3d4438"
			],
			veil: {
				color: 1844304,
				alpha: .16
			}
		}
	},
	{
		id: "wraithvale",
		name: "망령의 계곡",
		level: [701, 800],
		description: "독기 서린 물이 흐르는 깊은 골짜기. 범에게 먹힌 창귀와 망령이 길을 잃게 만든다.",
		monsters: [
			{
				type: "shade",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "centipede",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "tigerSlave",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "mountainGhost",
				weight: 4,
				depth: [.4, 1]
			},
			{
				type: "geuseundae",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 25,
			pack: 4,
			respawnSec: 12,
			near: 10
		},
		midBoss: {
			type: "miasmaGhost",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "계곡 아래에서 푸른 독기가 피어오릅니다."
		},
		lord: {
			type: "imugi",
			midBossKills: 3,
			omen: "물이 뒤집히며 승천하지 못한 이무기가 솟아오릅니다."
		},
		terrain: {
			seed: 8311,
			entrance: {
				x: 46.5,
				y: 75.5
			},
			exit: {
				x: 34.5,
				y: 4.5
			},
			lanes: [{
				axis: "y",
				at: 42,
				amp: 8,
				period: 12,
				phase: 4,
				half: 1.2,
				from: 3,
				to: 77
			}, {
				axis: "x",
				at: 40,
				amp: 2,
				period: 9,
				half: 1,
				from: 12,
				to: 68
			}],
			streams: [{
				at: 58,
				amp: 4,
				period: 11,
				half: 2.6,
				from: 0,
				to: 80,
				crossings: [
					{
						from: 37,
						to: 39,
						kind: "bridge"
					},
					{
						from: 14,
						to: 15,
						kind: "ford"
					},
					{
						from: 60,
						to: 61,
						kind: "ford"
					}
				]
			}, {
				at: 24,
				amp: 4,
				period: 9,
				phase: 3,
				half: 2.4,
				from: 0,
				to: 80,
				crossings: [
					{
						from: 43,
						to: 45,
						kind: "bridge"
					},
					{
						from: 20,
						to: 21,
						kind: "ford"
					},
					{
						from: 64,
						to: 65,
						kind: "ford"
					}
				]
			}],
			yards: [],
			ridges: [
				{
					axis: "y",
					at: 26,
					from: 32,
					to: 48
				},
				{
					axis: "y",
					at: 58,
					from: 32,
					to: 46
				},
				{
					axis: "x",
					at: 70,
					from: 10,
					to: 30
				},
				{
					axis: "x",
					at: 12,
					from: 48,
					to: 68
				},
				{
					axis: "y",
					at: 14,
					from: 8,
					to: 18
				}
			],
			buildings: [{
				type: "ruin",
				tx: 63,
				ty: 38
			}, {
				type: "ruin",
				tx: 17,
				ty: 36
			}],
			landmarks: [
				[
					"bones",
					36,
					46
				],
				[
					"bones",
					52,
					34
				],
				[
					"bones",
					20,
					64
				],
				[
					"bones",
					64,
					50
				],
				[
					"spiritTree",
					32,
					40
				],
				[
					"spiritTree",
					50,
					46
				],
				[
					"spiritTree",
					60,
					68
				],
				[
					"spiritTree",
					26,
					14
				],
				[
					"stele",
					38,
					71
				],
				[
					"stele",
					40,
					9
				]
			],
			props: {
				rock: 36,
				deadtree: 34,
				bones: 8,
				stump: 10,
				pine: 8,
				spiritTree: 3
			},
			density: [.07, .065],
			edge: {
				deadtree: 60,
				pine: 40
			},
			decor: {
				tuft: 46,
				reed: 38,
				bush: 16
			},
			decorRate: .5
		},
		look: {
			tint: 0x9cc0ae,
			ambient: "mist",
			sound: "gorge",
			map: [
				"#4c6a56",
				"#8f9474",
				"#3f8f6a",
				"#2f4a3a"
			],
			veil: {
				color: 1720376,
				alpha: .18
			}
		}
	},
	{
		id: "ghostwood",
		name: "귀곡의 숲",
		level: [801, 900],
		description: "붉은 부적이 나부끼는 귀신 숲. 도깨비가 장난을 걸고 구미호가 사람을 홀린다.",
		monsters: [
			{
				type: "dokkaebi",
				weight: 6,
				depth: [0, .45]
			},
			{
				type: "darkling",
				weight: 5,
				depth: [0, .65]
			},
			{
				type: "gumiho",
				weight: 5,
				depth: [.2, .85]
			},
			{
				type: "demon",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "dueoksini",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 25,
			pack: 4,
			respawnSec: 12,
			near: 10
		},
		midBoss: {
			type: "elderFox",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "어디선가 여인의 웃음소리가 들립니다."
		},
		lord: {
			type: "dokkaebiKing",
			midBossKills: 3,
			omen: "도깨비불이 줄지어 늘어서고 대왕이 행차합니다."
		},
		terrain: {
			seed: 9413,
			entrance: {
				x: 36.5,
				y: 75.5
			},
			exit: {
				x: 48.5,
				y: 4.5
			},
			lanes: [
				{
					axis: "y",
					at: 36,
					amp: 5,
					period: 9,
					half: 1.1,
					from: 34,
					to: 77
				},
				{
					axis: "y",
					at: 46,
					amp: 5,
					period: 9,
					phase: 5,
					half: 1.1,
					from: 3,
					to: 40
				},
				{
					axis: "x",
					at: 37,
					amp: 3,
					period: 8,
					half: 1.1,
					from: 10,
					to: 70
				},
				{
					axis: "x",
					at: 57,
					amp: 4,
					period: 9,
					half: 1,
					from: 12,
					to: 68
				},
				{
					axis: "x",
					at: 17,
					amp: 3,
					period: 8,
					half: 1,
					from: 12,
					to: 68
				}
			],
			streams: [],
			ridges: [{
				axis: "y",
				at: 58,
				from: 44,
				to: 54
			}, {
				axis: "x",
				at: 26,
				from: 14,
				to: 30
			}],
			yards: [[
				52,
				20,
				62,
				28
			], [
				16,
				44,
				26,
				52
			]],
			buildings: [{
				type: "pavilion",
				tx: 57,
				ty: 22
			}, {
				type: "ruin",
				tx: 20,
				ty: 46
			}],
			landmarks: [
				...[
					[33, 70],
					[40, 70],
					[44, 44],
					[30, 40],
					[54, 30],
					[18, 54],
					[62, 62],
					[26, 20],
					[40, 14],
					[54, 10],
					[66, 42],
					[14, 34]
				].map(([e, t]) => [
					"spiritTree",
					e,
					t
				]),
				[
					"jangseung",
					32,
					66
				],
				[
					"jangseung",
					39,
					66
				],
				[
					"lantern",
					52,
					26
				],
				[
					"lantern",
					62,
					26
				],
				[
					"lantern",
					24,
					50
				],
				[
					"cairn",
					48,
					36
				],
				[
					"cairn",
					34,
					52
				],
				[
					"bones",
					60,
					50
				],
				[
					"bones",
					24,
					60
				]
			],
			props: {
				deadtree: 30,
				pine: 34,
				maple: 14,
				spiritTree: 7,
				rock: 8,
				stump: 7
			},
			density: [.105, .09],
			edge: {
				pine: 55,
				deadtree: 45
			},
			decor: {
				tuft: 52,
				bush: 40,
				flower: 8
			},
			decorRate: .42
		},
		look: {
			tint: 0xb48aa8,
			ambient: "souls",
			sound: "whisper",
			map: [
				"#54465a",
				"#8f7768",
				"#3d6a7c",
				"#3a2c40"
			],
			veil: {
				color: 3674172,
				alpha: .18
			},
			redMoon: !0
		}
	},
	{
		id: "hellgate",
		name: "지옥문과 사령의 전당",
		level: [901, 1e3],
		description: "무너진 사찰 너머로 지옥문이 열렸다. 저승의 군세가 붉은 달 아래 모여든다.",
		monsters: [
			{
				type: "specter",
				weight: 6,
				depth: [0, .55]
			},
			{
				type: "fiend",
				weight: 5,
				depth: [0, .75]
			},
			{
				type: "reaper",
				weight: 4,
				depth: [.2, 1]
			},
			{
				type: "rakshasa",
				weight: 5,
				depth: [.4, 1]
			},
			{
				type: "guardian",
				weight: 4,
				depth: [.55, 1]
			}
		],
		spawn: {
			areas: 25,
			pack: 4,
			respawnSec: 12,
			near: 10
		},
		midBoss: {
			type: "rakshasaKing",
			chance: .04,
			minKills: 30,
			cooldownSec: 180,
			omen: "무너진 전각에서 붉은 불길이 솟구칩니다."
		},
		lord: {
			type: "wraithLord",
			midBossKills: 3,
			omen: "지옥문이 열리고 모든 원한이 한곳으로 모여듭니다."
		},
		terrain: {
			seed: 10007,
			entrance: {
				x: 40.5,
				y: 75.5
			},
			exit: {
				x: 40.5,
				y: 4.5
			},
			lanes: [{
				axis: "y",
				at: 40,
				amp: 0,
				period: 1,
				half: 2.1,
				from: 3,
				to: 77
			}, {
				axis: "x",
				at: 40,
				amp: 0,
				period: 1,
				half: 1.6,
				from: 10,
				to: 70
			}],
			streams: [],
			ridges: [{
				axis: "y",
				at: 8,
				from: 20,
				to: 34
			}, {
				axis: "y",
				at: 71,
				from: 46,
				to: 58
			}],
			yards: [
				[
					30,
					50,
					50,
					62
				],
				[
					28,
					28,
					52,
					46
				],
				[
					28,
					9,
					52,
					21
				],
				[
					12,
					34,
					24,
					48
				],
				[
					56,
					34,
					68,
					48
				],
				[
					14,
					12,
					24,
					22
				],
				[
					56,
					14,
					66,
					24
				],
				[
					14,
					56,
					24,
					66
				],
				[
					56,
					56,
					66,
					66
				]
			],
			buildings: [
				{
					type: "pavilion",
					tx: 32,
					ty: 31
				},
				{
					type: "pavilion",
					tx: 48,
					ty: 31
				},
				{
					type: "ruin",
					tx: 15,
					ty: 41
				},
				{
					type: "ruin",
					tx: 65,
					ty: 41
				},
				{
					type: "hellGate",
					tx: 33,
					ty: 13
				},
				{
					type: "hellGate",
					tx: 47,
					ty: 13
				},
				{
					type: "ruin",
					tx: 19,
					ty: 17
				},
				{
					type: "pavilion",
					tx: 61,
					ty: 19
				},
				{
					type: "ruin",
					tx: 19,
					ty: 61
				},
				{
					type: "ruin",
					tx: 61,
					ty: 61
				}
			],
			landmarks: [
				[
					"pagoda",
					34,
					40
				],
				[
					"pagoda",
					46,
					40
				],
				[
					"pagoda",
					35,
					56
				],
				[
					"pagoda",
					45,
					56
				],
				[
					"pagoda",
					21,
					45
				],
				[
					"pagoda",
					59,
					45
				],
				...[
					[36, 66],
					[44, 66],
					[36, 60],
					[44, 60],
					[36, 48],
					[44, 48],
					[36, 24],
					[44, 24],
					[30, 44],
					[50, 44],
					[37, 10],
					[43, 10]
				].map(([e, t]) => [
					"brazier",
					e,
					t
				]),
				...[
					[31, 51],
					[49, 51],
					[31, 61],
					[49, 61],
					[29, 36],
					[51, 36],
					[29, 20],
					[51, 20],
					[13, 47],
					[67, 35],
					[57, 47],
					[23, 35],
					[15, 21],
					[65, 57],
					[23, 57],
					[57, 23]
				].map(([e, t]) => [
					"pillar",
					e,
					t
				]),
				[
					"bones",
					33,
					53
				],
				[
					"bones",
					47,
					58
				],
				[
					"bones",
					31,
					38
				],
				[
					"bones",
					49,
					42
				],
				[
					"bones",
					20,
					38
				],
				[
					"bones",
					57,
					60
				]
			],
			props: {
				deadtree: 30,
				rock: 26,
				pillar: 16,
				bones: 12,
				stump: 8,
				stele: 8
			},
			density: [.05, .05],
			edge: {
				deadtree: 75,
				pine: 25
			},
			decor: {
				tuft: 78,
				bush: 22
			},
			decorRate: .26
		},
		look: {
			tint: 0xd8948a,
			ambient: "embers",
			sound: "hell",
			map: [
				"#5c4040",
				"#a08478",
				"#7a2a20",
				"#3f2828"
			],
			veil: {
				color: 4852752,
				alpha: .2
			},
			redMoon: !0
		}
	}
], tt = new Map(N.map((e) => [e.id, e])), nt = (e) => tt.has(e), rt = (e) => tt.get(e), it = ({ level: [e, t] }, n) => n < e ? n - e : n > t ? n - t : 0, at = .5, ot = (e, t, n) => Math.max(1, Math.round(M[n].exp * Math.min(et(t, M[n].level).exp, e && it(e, t) >= 100 ? at : 1))), st = (e) => N.filter((t) => e >= t.level[0]), 
// src/data/player.ts
P = {
	radius: .3,
	speed: 4.2,
	shootingSpeedRate: .55,
	attackRange: 6.5,
	attackCooldown: .55,
	attackAnimTime: .3,
	arrowSpeed: 15,
	arrowRadius: .12,
	critChance: .15,
	critRate: 1.6,
	comboRate: .6,
	invulnerableTime: .35,
	outOfCombatDelay: 5,
	hpRegenRate: .004,
	hpRegenRateOutOfCombat: .05,
	mpRegenPerSec: 2.2
};
function ct(e) {
	let t = i(e) - 1;
	return {
		maxHp: 100 + 18 * t,
		maxMp: 40 + 5 * t,
		attack: 14 + 3 * t,
		defense: 2 + t,
		attackSpeed: 0,
		accuracy: 1,
		critChance: P.critChance,
		moveSpeed: 0,
		mpRegen: P.mpRegenPerSec,
		evasion: 0,
		penetration: 0,
		critDamage: P.critRate,
		skillDamage: 0,
		comboChance: 0,
		healing: 0,
		resist: 0
	};
}
var lt = {
	archer: {
		id: "archer",
		name: "궁수",
		playable: !0,
		title: "먼 거리의 명사수",
		description: "멀리서 화살을 쏘아 다가오기 전에 쓰러뜨린다. 몸이 약하므로 거리를 지켜야 한다.",
		stats: ct,
		gear: {
			weapon: "bow",
			quiver: "quiver"
		},
		slotLabel: {
			weapon: "활",
			quiver: "화살통"
		},
		attack: {
			kind: "shot",
			range: P.attackRange,
			cooldown: P.attackCooldown,
			speed: P.arrowSpeed,
			radius: P.arrowRadius
		},
		attackTime: P.attackAnimTime,
		attackMoveRate: P.shootingSpeedRate,
		basicSkill: {
			name: "관통",
			mpCost: 12,
			cooldown: 4,
			damageRate: 2.2,
			range: 9,
			icon: "uiSkill",
			effect: {
				kind: "shot",
				speed: 19,
				radius: .3
			}
		},
		starter: { items: [
			["book_heavyShot", 1],
			["hpPotion", 3],
			["mpPotion", 2]
		] },
		look: {
			sheet: "archer",
			upper: "archerUpper",
			legs: "archerLegs",
			gear: "hornBow",
			portrait: "uiPortrait",
			attackIcon: "uiAttack",
			weaponIcon: "itWeapon",
			offhandIcon: "itQuiver",
			figure: "uiFigureArcher",
			color: "#9fd6a4"
		}
	},
	swordsman: {
		id: "swordsman",
		name: "검객",
		playable: !0,
		title: "한 걸음 안의 칼",
		description: "적의 코앞에서 칼을 휘두른다. 닿는 거리가 짧은 대신 한 번의 피해가 크고 잘 버틴다.",
		stats: (e) => {
			let t = i(e) - 1;
			return {
				...ct(e),
				maxHp: 135 + 25 * t,
				maxMp: 34 + 4 * t,
				attack: 17 + 3.5 * t,
				defense: 5 + 1.6 * t,
				evasion: .03
			};
		},
		gear: {
			weapon: "sword",
			quiver: "scabbard"
		},
		slotLabel: {
			weapon: "검",
			quiver: "칼집"
		},
		attack: {
			kind: "slash",
			cooldown: .6,
			reach: 1.7,
			arc: 2.1,
			windup: .13,
			splash: {
				targets: 2,
				rate: .45
			},
			combo: [
				1,
				1,
				1.55
			],
			comboReset: 1.4
		},
		attackTime: .36,
		attackMoveRate: .5,
		basicSkill: {
			name: "돌진베기",
			mpCost: 10,
			cooldown: 4,
			damageRate: 2,
			range: 5,
			icon: "uiLunge",
			effect: {
				kind: "lunge",
				reach: 1.9,
				arc: 2.2,
				targets: 3,
				evade: .25
			}
		},
		starter: {
			items: [
				["longsword1", 1],
				["book_flash", 1],
				["hpPotion", 5],
				["mpPotion", 2]
			],
			wear: "longsword1"
		},
		look: {
			sheet: "swordsman",
			upper: "swordsmanUpper",
			legs: "swordsmanLegs",
			gear: "ironSword",
			portrait: "uiPortraitSword",
			attackIcon: "uiAttackSword",
			weaponIcon: "itSword",
			offhandIcon: "itScabbard",
			figure: "uiFigureSword",
			color: "#a9bcff"
		}
	},
	taoist: {
		id: "taoist",
		name: "도사",
		playable: !1,
		title: "부적과 술법",
		description: "부적으로 귀신을 다스린다. 준비 중인 직업이다."
	},
	monk: {
		id: "monk",
		name: "승려",
		playable: !1,
		title: "염불과 치유",
		description: "불력으로 몸을 지키고 상처를 낫게 한다. 준비 중인 직업이다."
	},
	fighter: {
		id: "fighter",
		name: "격투가",
		playable: !1,
		title: "맨주먹의 달인",
		description: "주먹과 발로 쉴 새 없이 몰아친다. 준비 중인 직업이다."
	}
};
Object.keys(lt);
function ut(e) {
	let t = lt[e];
	if (!t.playable) throw Error(`아직 플레이할 수 없는 직업: ${t.name}`);
	return t;
}
var dt = [
	100,
	200,
	400,
	800,
	3200,
	12800,
	51200,
	204800,
	819200
], en = {}, tn = [
	1,
	1.02,
	1.04,
	1.06,
	1.1,
	1.13,
	1.16,
	1.2,
	1.25,
	1.3
], nn = [
	1,
	1.01,
	1.02,
	1.03,
	1.05,
	1.065,
	1.08,
	1.1,
	1.125,
	1.15
], rn = Array(10).fill(1), an = {
	flash: {
		power: "damage",
		rate: tn
	},
	chainBlade: {
		power: "damage",
		rate: tn
	},
	crescent: {
		power: "damage",
		rate: tn
	},
	muhyeong: {
		power: null,
		rate: rn
	},
	heavyShot: {
		power: "damage",
		rate: tn
	},
	volley: {
		power: "damage",
		rate: tn
	},
	fullMoon: {
		power: "damage",
		rate: tn
	},
	waterGuard: {
		power: "absorb",
		rate: nn
	},
	calmMind: {
		power: "heal",
		rate: nn
	},
	skyStep: {
		power: null,
		rate: rn
	}
}, on = /* @__PURE__ */ new Set([
	"flash",
	"chainBlade",
	"crescent",
	"muhyeong"
]), sn = (e) => en[e] ?? dt, cn = (e, t) => sn(e).slice(0, t).reduce((e, t) => e + t, 0), 
// src/data/skills.ts
ln = ([e, t], n) => e + (t - e) * n / 100, un = {
	hit: 0,
	extra: 0,
	extraMax: 0
}, dn = {
	category: "archer",
	mode: "passive",
	skillType: "buff",
	mpCost: 0,
	cooldown: 0,
	baseDamage: 0,
	masterDamage: 0,
	range: 0,
	training: {
		use: 0,
		...un
	}
}, F = {
	heavyShot: {
		skillId: "heavyShot",
		mode: "active",
		grade: "common",
		skillName: "이격필살",
		category: "archer",
		skillType: "attack",
		description: "숨을 멈추고 온 힘을 실어 한 발을 쏜다. 익힐수록 강해지고 더 많은 적을 꿰뚫는다.",
		mpCost: 14,
		cooldown: 6,
		baseDamage: 3.2,
		masterDamage: 4.6,
		range: 7.5,
		effect: {
			kind: "shot",
			arrows: [1, 1],
			interval: 0,
			targets: [1, 4],
			arrowSpeed: 21,
			arrowRadius: .2
		},
		training: {
			use: .15,
			hit: .2,
			extra: .05,
			extraMax: .15
		},
		unlockCondition: { level: 1 }
	},
	volley: {
		skillId: "volley",
		mode: "active",
		grade: "common",
		skillName: "연환격",
		category: "archer",
		skillType: "attack",
		description: "화살을 고리처럼 이어 쏜다. 익힐수록 이어지는 화살이 늘어난다.",
		mpCost: 13,
		cooldown: 7,
		baseDamage: .95,
		masterDamage: 1.1,
		range: 6.5,
		effect: {
			kind: "shot",
			arrows: [4, 7],
			interval: .09,
			targets: [1, 1],
			arrowSpeed: 17,
			arrowRadius: .12
		},
		training: {
			use: .15,
			hit: .2,
			extra: .05,
			extraMax: .15
		},
		unlockCondition: { level: 1 }
	},
	waterGuard: {
		skillId: "waterGuard",
		mode: "active",
		grade: "common",
		skillName: "수벽",
		category: "archer",
		skillType: "guard",
		description: "물결 같은 기운을 둘러 한동안 피해를 대신 받게 한다.",
		mpCost: 12,
		cooldown: 20,
		baseDamage: 0,
		masterDamage: 0,
		range: 0,
		effect: {
			kind: "shield",
			duration: 10,
			absorb: [.2, .45]
		},
		training: {
			use: .8,
			...un
		},
		unlockCondition: { level: 11 }
	},
	fullMoon: {
		skillId: "fullMoon",
		mode: "active",
		grade: "rare",
		skillName: "만월경",
		category: "archer",
		skillType: "area",
		description: "보름달처럼 둥근 기운을 터뜨려 주위의 적을 한꺼번에 친다. 익힐수록 넓어지고 더 많은 적에게 닿는다.",
		mpCost: 16,
		cooldown: 9,
		baseDamage: 1.5,
		masterDamage: 2,
		range: 3,
		effect: {
			kind: "nova",
			radius: [3, 4.2],
			targets: [5, 10]
		},
		training: {
			use: .15,
			hit: .15,
			extra: .03,
			extraMax: .12
		},
		unlockCondition: { level: 31 }
	},
	skyStep: {
		skillId: "skyStep",
		mode: "active",
		grade: "uncommon",
		skillName: "비천보",
		category: "archer",
		skillType: "move",
		description: "땅을 박차고 뒤로 물러난다. 물러나는 동안에는 맞지 않는다.",
		mpCost: 8,
		cooldown: 7,
		baseDamage: 0,
		masterDamage: 0,
		range: 2,
		effect: {
			kind: "dash",
			distance: [3, 4.5],
			evade: [.35, .8]
		},
		training: {
			use: .4,
			...un
		},
		unlockCondition: { level: 21 }
	},
	calmMind: {
		skillId: "calmMind",
		mode: "active",
		grade: "common",
		skillName: "도심경",
		category: "archer",
		skillType: "heal",
		description: "고요히 마음을 다스려 HP와 MP 가운데 더 모자란 쪽을 채운다.",
		mpCost: 6,
		cooldown: 18,
		baseDamage: 0,
		masterDamage: 0,
		range: 0,
		effect: {
			kind: "heal",
			hp: [.22, .45],
			mp: [.35, .6]
		},
		training: {
			use: .8,
			...un
		},
		unlockCondition: { level: 11 }
	},
	insight: {
		...dn,
		skillId: "insight",
		grade: "uncommon",
		skillName: "심안",
		description: "마음의 눈으로 적의 빈틈을 본다. 명중률과 치명타 확률이 오른다.",
		effect: {
			kind: "passive",
			add: {
				accuracy: [.04, .1],
				critChance: [.06, .16]
			}
		},
		practice: {
			trigger: "crit",
			gain: .08,
			interval: 1.5
		},
		unlockCondition: { level: 21 }
	},
	arhat: {
		...dn,
		skillId: "arhat",
		grade: "rare",
		skillName: "나한기공",
		description: "산사에서 전해 온 호흡으로 몸을 단단히 한다. 공격력과 방어력이 오른다.",
		effect: {
			kind: "passive",
			rate: {
				attack: [.08, .2],
				defense: [.1, .3]
			}
		},
		practice: {
			trigger: "hurt",
			gain: .1,
			interval: 1.5
		},
		unlockCondition: { level: 41 }
	},
	swiftHand: {
		...dn,
		skillId: "swiftHand",
		grade: "rare",
		skillName: "속사결",
		description: "시위를 놓기 전에 다음 화살을 쥔다. 공격속도가 오른다.",
		effect: {
			kind: "passive",
			add: { attackSpeed: [.08, .22] }
		},
		practice: {
			trigger: "hit",
			gain: .05,
			interval: 1.5
		},
		unlockCondition: { level: 71 }
	},
	armorBreak: {
		...dn,
		skillId: "armorBreak",
		grade: "rare",
		skillName: "파갑공",
		description: "갑옷의 이음매를 꿰뚫는다. 적의 방어력을 일부 무시한다.",
		effect: {
			kind: "passive",
			add: { penetration: [.15, .45] }
		},
		practice: {
			trigger: "pierce",
			gain: .05,
			interval: 1.5
		},
		unlockCondition: { level: 111 }
	},
	flash: {
		skillId: "flash",
		mode: "active",
		grade: "common",
		skillName: "일섬",
		category: "swordsman",
		skillType: "attack",
		description: "칼집에서 뽑는 순간 이미 베었다. 한 명에게 온 힘을 싣는다.",
		mpCost: 13,
		cooldown: 6,
		baseDamage: 3.9,
		masterDamage: 5.8,
		range: 2.2,
		effect: {
			kind: "slash",
			hits: [1, 1],
			interval: 0,
			reach: [2.2, 2.6],
			arc: 1.1,
			targets: [1, 1],
			windup: .1
		},
		training: {
			use: .15,
			hit: .2,
			extra: .05,
			extraMax: .15
		},
		unlockCondition: { level: 1 }
	},
	chainBlade: {
		skillId: "chainBlade",
		mode: "active",
		grade: "common",
		skillName: "연환검",
		category: "swordsman",
		skillType: "attack",
		description: "칼끝이 고리를 그리며 쉬지 않고 이어진다. 익힐수록 이어지는 검격이 늘어난다.",
		mpCost: 14,
		cooldown: 7,
		baseDamage: 1,
		masterDamage: 1.2,
		range: 1.8,
		effect: {
			kind: "slash",
			hits: [3, 6],
			interval: .16,
			reach: [1.8, 2],
			arc: 1.7,
			targets: [2, 3],
			windup: .08
		},
		training: {
			use: .15,
			hit: .2,
			extra: .05,
			extraMax: .15
		},
		unlockCondition: { level: 1 }
	},
	crescent: {
		skillId: "crescent",
		mode: "active",
		grade: "rare",
		skillName: "반월참",
		category: "swordsman",
		skillType: "area",
		description: "반달 모양의 큰 검격으로 앞을 휩쓴다. 익힐수록 넓어지고 더 많은 적을 벤다.",
		mpCost: 16,
		cooldown: 8,
		baseDamage: 1.8,
		masterDamage: 2.5,
		range: 2.8,
		effect: {
			kind: "slash",
			hits: [1, 1],
			interval: 0,
			reach: [2.8, 3.6],
			arc: 3.4,
			targets: [5, 10],
			windup: .14
		},
		training: {
			use: .15,
			hit: .15,
			extra: .03,
			extraMax: .12
		},
		unlockCondition: { level: 31 }
	},
	muhyeong: {
		skillId: "muhyeong",
		mode: "active",
		grade: "rare",
		skillName: "무형검",
		category: "swordsman",
		skillType: "attack",
		description: "칼을 휘둘러 칼끝에서 둥근 검기를 날려 보낸다. 먼 곳의 한 명에게만 닿는다.",
		mpCost: 30,
		cooldown: 5,
		baseDamage: 2.5,
		masterDamage: 4,
		range: 6.5,
		effect: {
			kind: "shot",
			arrows: [1, 1],
			interval: 0,
			targets: [1, 1],
			arrowSpeed: 19,
			arrowRadius: .26,
			charge: {
				windup: .12,
				recover: .33,
				accel: 60,
				look: "swordOrb"
			}
		},
		training: {
			use: 0,
			...un
		},
		unlockCondition: { level: 100 }
	},
	ironWall: {
		...dn,
		category: "swordsman",
		skillId: "ironWall",
		grade: "uncommon",
		skillType: "guard",
		skillName: "철벽심법",
		description: "숨을 단전에 가라앉혀 몸을 쇠벽처럼 굳힌다. 방어력과 최대 HP가 오른다.",
		effect: {
			kind: "passive",
			rate: {
				defense: [.2, .55],
				maxHp: [.06, .18]
			}
		},
		practice: {
			trigger: "hurt",
			gain: .1,
			interval: 1.5
		},
		unlockCondition: { level: 11 }
	},
	swordAura: {
		...dn,
		category: "swordsman",
		skillId: "swordAura",
		grade: "rare",
		skillName: "검기집중",
		description: "흩어진 기운을 칼날에 모은다. 공격력과 치명타 확률이 오른다.",
		effect: {
			kind: "passive",
			add: { critChance: [.05, .14] },
			rate: { attack: [.08, .22] }
		},
		practice: {
			trigger: "crit",
			gain: .08,
			interval: 1.5
		},
		unlockCondition: { level: 21 }
	}
}, I = { muhyeong: [
	{
		name: "입문",
		need: 500,
		rate: 2.5
	},
	{
		name: "초식",
		need: 1500,
		rate: 2.6
	},
	{
		name: "숙련",
		need: 4e3,
		rate: 2.7
	},
	{
		name: "정교",
		need: 9e3,
		rate: 2.85
	},
	{
		name: "완성",
		need: 6e4,
		rate: 3
	},
	{
		name: "심화",
		need: 12e4,
		rate: 3.15
	},
	{
		name: "고수",
		need: 18e4,
		rate: 3.3
	},
	{
		name: "절정",
		need: 24e4,
		rate: 3.5
	},
	{
		name: "극의",
		need: 335e3,
		rate: 3.7
	},
	{
		name: "대성",
		need: 0,
		rate: 4
	}
] }, er = (e) => e.reduce((e, t) => e + t.need, 0), tr = Object.keys(F), nr = (e) => tr.filter((t) => F[t].category === e), rr = [
	{
		from: 0,
		name: "초급"
	},
	{
		from: 20,
		name: "중급"
	},
	{
		from: 40,
		name: "숙련"
	},
	{
		from: 60,
		name: "고급"
	},
	{
		from: 80,
		name: "달인"
	},
	{
		from: 100,
		name: "대성"
	}
], ir = [
	"use",
	"hit",
	"extra",
	"practice"
];
function ar(e, t) {
	let { mode: n, cooldown: r, training: i, practice: a } = F[e];
	return t === "art" ? an[e] ? 1 / r : 0 : I[e] ? t === "extra" ? 0 : 1 / r : t === "practice" ? a ? 1 / a.interval : 0 : n === "passive" || i[t] === 0 ? 0 : (t === "extra" ? Math.floor(i.extraMax / i.extra + 1e-9) : 1) / r;
}
var or = (e) => e + ((
// src/systems/text.ts
function(e) {
	let t = e.charCodeAt(e.length - 1) - 44032;
	return t >= 0 && t < 11172 && t % 28 > 0;
})(e) ? "을" : "를"), 
// src/data/items.ts
sr = {
	common: {
		name: "일반",
		color: "#c9c2b2"
	},
	uncommon: {
		name: "고급",
		color: "#7fcf82"
	},
	rare: {
		name: "희귀",
		color: "#6db0ff"
	},
	hero: {
		name: "영웅",
		color: "#c98bff"
	},
	legend: {
		name: "전설",
		color: "#ffb040"
	},
	unique: {
		name: "유니크",
		color: "#3fe0d0"
	},
	mythic: {
		name: "신화",
		color: "#ff6b5e"
	}
}, L = [
	"weapon",
	"quiver",
	"helmet",
	"armor",
	"gloves",
	"shoes",
	"necklace",
	"ring"
], cr = {
	common: null,
	uncommon: null,
	rare: "rareBow",
	hero: "heroBow",
	legend: "legendBow",
	unique: "tigerBow",
	mythic: "legendBow"
}, R = (e, t, n, r, i, a, o, s, c = {}) => ({
	id: e,
	type: "equipment",
	slot: t,
	grade: n,
	level: se(r),
	price: i,
	name: a,
	stats: o,
	description: s,
	maxStack: 1,
	kind: t === "weapon" ? "bow" : t === "quiver" ? "quiver" : null,
	appearanceId: t === "weapon" ? cr[n] : null,
	weaponEffect: null,
	unique: !1,
	enhancementMaxLevel: 10,
	...c
}), lr = [
	R("bow1", "weapon", "common", 1, 70, "사냥꾼의 목궁", { attack: 3 }, "산골 사냥꾼이 쓰던 튼튼한 나무 활."),
	R("bow2", "weapon", "uncommon", 3, 220, "흑각궁", {
		attack: 7,
		critChance: .02
	}, "검은 물소 뿔을 덧댄 활."),
	R("bow3", "weapon", "rare", 6, 1220, "백전노장의 각궁", {
		attack: 13,
		critChance: .04,
		attackSpeed: .05
	}, "수많은 싸움을 치른 무관이 물려준 활."),
	R("bow4", "weapon", "hero", 10, 7200, "범 힘줄 활", {
		attack: 22,
		critChance: .06,
		attackSpeed: .08
	}, "큰 범의 힘줄로 시위를 메웠다."),
	R("bow5", "weapon", "legend", 15, 28800, "주몽의 활", {
		attack: 34,
		critChance: .09,
		attackSpeed: .12,
		accuracy: .05
	}, "활 잘 쏘는 이의 이름이 깃든 활."),
	R("bow6", "weapon", "mythic", 20, 1e5, "해모수의 천궁", {
		attack: 52,
		critChance: .12,
		attackSpeed: .18,
		accuracy: .08
	}, "해를 품은 듯 스스로 빛나는 활."),
	R("longbow1", "weapon", "common", 1, 40, "초보자 장궁", {
		attack: 2,
		accuracy: .02
	}, "활을 처음 잡는 이에게 알맞은 가벼운 활."),
	R("longbow15", "weapon", "uncommon", 15, 2100, "산적 토벌 장궁", {
		attack: 14,
		critChance: .03
	}, "관아에서 산적을 치러 가는 군졸에게 내준 활."),
	R("longbow25", "weapon", "uncommon", 25, 6200, "안개 계곡 장궁", {
		attack: 21,
		critChance: .03,
		accuracy: .03
	}, "안개 속에서도 살이 곧게 나간다."),
	R("longbow40", "weapon", "rare", 40, 3e4, "산군의 장궁", {
		attack: 40,
		critChance: .05,
		attackSpeed: .03
	}, "산군의 숲을 지키던 포수가 남긴 활."),
	R("longbow50", "weapon", "rare", 50, 52e3, "나찰의 장궁", {
		attack: 50,
		critChance: .05,
		attackSpeed: .04
	}, "나찰의 뿔로 활고자를 깎았다."),
	R("quiver1", "quiver", "common", 1, 50, "가죽 화살통", {
		accuracy: .02,
		attack: 1
	}, "거친 소가죽으로 만든 화살통."),
	R("quiver2", "quiver", "uncommon", 3, 170, "자작나무 화살통", {
		accuracy: .03,
		attack: 2,
		attackSpeed: .03
	}, "가볍고 물에 젖지 않는다."),
	R("quiver3", "quiver", "rare", 6, 930, "매깃 화살통", {
		accuracy: .05,
		attack: 4,
		attackSpeed: .06
	}, "보라매 깃을 단 화살이 담겼다."),
	R("quiver4", "quiver", "hero", 10, 5700, "번개 맞은 대추나무 전통", {
		accuracy: .07,
		attack: 7,
		attackSpeed: .1
	}, "벼락 맞은 나무는 삿된 것을 쫓는다."),
	R("helmet1", "helmet", "common", 1, 45, "패랭이", {
		defense: 1,
		maxHp: 6
	}, "햇볕과 비를 막아 주는 대나무 갓."),
	R("helmet2", "helmet", "uncommon", 3, 160, "전립", {
		defense: 2,
		maxHp: 14
	}, "군졸이 쓰던 단단한 벙거지."),
	R("helmet3", "helmet", "rare", 6, 860, "쇠투구", {
		defense: 3,
		maxHp: 28,
		maxMp: 6
	}, "옻칠한 쇠로 이마를 감쌌다."),
	R("helmet5", "helmet", "legend", 14, 24e3, "도깨비감투", {
		defense: 6,
		maxHp: 60,
		evasion: .06
	}, "쓰면 모습이 흐려진다는 감투."),
	R("armor1", "armor", "common", 1, 65, "누비옷", {
		defense: 2,
		maxHp: 10
	}, "솜을 두껍게 누빈 옷."),
	R("armor2", "armor", "uncommon", 3, 210, "가죽 찰갑", {
		defense: 3,
		maxHp: 24
	}, "가죽 조각을 엮은 갑옷."),
	R("armor3", "armor", "rare", 6, 1150, "두정갑", {
		defense: 6,
		maxHp: 48
	}, "안쪽에 쇳조각을 대고 못으로 박은 갑옷."),
	R("armor4", "armor", "hero", 10, 6900, "용비늘 두정갑", {
		defense: 10,
		maxHp: 90,
		evasion: .02
	}, "비늘 하나하나에 서늘한 기운이 돈다."),
	R("gloves1", "gloves", "common", 1, 40, "무명 토시", {
		attackSpeed: .02,
		defense: 1
	}, "활시위에 소매가 걸리지 않게 한다."),
	R("gloves2", "gloves", "uncommon", 3, 150, "가죽 토시", {
		attackSpeed: .05,
		defense: 1
	}, "손목을 단단히 잡아 준다."),
	R("gloves3", "gloves", "rare", 6, 830, "옥 깍지 장갑", {
		attackSpeed: .08,
		critChance: .03,
		defense: 2
	}, "엄지에 옥 깍지가 달렸다."),
	R("shoes1", "shoes", "common", 1, 40, "짚신", { moveSpeed: .02 }, "가볍지만 금방 닳는다."),
	R("shoes2", "shoes", "uncommon", 3, 150, "가죽 갖신", {
		moveSpeed: .04,
		defense: 1
	}, "질긴 가죽을 덧댄 신."),
	R("shoes3", "shoes", "rare", 6, 830, "바람 목화", {
		moveSpeed: .07,
		defense: 2,
		evasion: .03
	}, "신으면 발걸음이 바람 같다."),
	R("necklace1", "necklace", "common", 1, 55, "나무 염주", { maxMp: 6 }, "절에서 얻은 소박한 염주."),
	R("necklace2", "necklace", "uncommon", 3, 180, "옥 목걸이", {
		maxMp: 12,
		mpRegen: .3
	}, "맑은 옥이 마음을 가라앉힌다."),
	R("necklace3", "necklace", "rare", 6, 990, "산신의 곡옥", {
		maxMp: 24,
		mpRegen: .7
	}, "산신에게 바치던 굽은 옥."),
	R("ring1", "ring", "common", 1, 55, "구리 가락지", {
		critChance: .01,
		attack: 1
	}, "손때 묻은 구리 가락지."),
	R("ring2", "ring", "uncommon", 3, 180, "은 가락지", {
		critChance: .03,
		attack: 2
	}, "달빛에 은은히 빛난다."),
	R("ring3", "ring", "rare", 6, 990, "달무리 가락지", {
		critChance: .05,
		attack: 4,
		evasion: .02
	}, "달무리가 서린 은백색 가락지."),
	R("flameBow", "weapon", "hero", 24, 26e3, "폭염의 장궁", {
		attack: 38,
		critChance: .05,
		attackSpeed: .06
	}, "꺼지지 않는 불씨를 품어 활대가 늘 타오른다.", {
		appearanceId: "flameBow",
		weaponEffect: "flameBurst"
	}),
	R("beastTusk", "necklace", "rare", 8, 1800, "광폭한 엄니 목걸이", {
		attack: 6,
		critChance: .03,
		maxHp: 30
	}, "부러진 뒤에도 뜨거운 엄니를 꿰었다.", { unique: !0 }),
	R("lordNecklace", "necklace", "legend", 18, 38e3, "원혼의 목걸이", {
		attack: 14,
		maxMp: 60,
		mpRegen: 2,
		critChance: .06
	}, "들판의 우왕이 목에 걸고 있던, 원혼이 서린 차가운 구슬.", { unique: !0 }),
	R("venomGloves", "gloves", "hero", 26, 21e3, "독안개 비갑", {
		attack: 12,
		attackSpeed: .13,
		critChance: .05,
		defense: 8
	}, "계곡의 독안개가 배어 푸르게 빛난다.", { unique: !0 }),
	R("whiteTigerBow", "weapon", "legend", 36, 92e3, "백호의 장궁", {
		attack: 72,
		critChance: .12,
		attackSpeed: .1,
		accuracy: .05
	}, "산군이 지키던 흰 범의 뼈로 만든 활.", {
		unique: !0,
		appearanceId: "tigerBow",
		weaponEffect: "tigerFang"
	}),
	R("rakshasaArmor", "armor", "legend", 44, 98e3, "나찰의 갑옷", {
		defense: 48,
		maxHp: 420,
		attack: 14
	}, "산채 두목이 보물로 숨겨 둔 갑옷. 나찰의 붉은 비늘이 스스로 아문다.", { unique: !0 }),
	R("guardianRing", "ring", "mythic", 48, 24e4, "수호자의 반지", {
		attack: 34,
		critChance: .12,
		penetration: .12,
		defense: 20,
		maxHp: 200
	}, "산적이 폐사찰에서 훔쳐 낸, 수호령의 반지.", { unique: !0 }),
	R("spurRing", "ring", "rare", 6, 1300, "싸움닭의 며느리발톱", {
		attack: 5,
		critChance: .04
	}, "닳을수록 날카로워지는 발톱을 고리에 끼웠다.", { unique: !0 }),
	R("invaderHelm", "helmet", "legend", 58, 15e4, "왜장의 투구", {
		defense: 24,
		maxHp: 260,
		critChance: .04
	}, "물리친 왜구 대장에게서 거둔 전리품.", { unique: !0 }),
	R("mourningBeads", "necklace", "legend", 68, 21e4, "곡소리 염주", {
		attack: 18,
		maxMp: 160,
		mpRegen: 5,
		critChance: .07
	}, "굴릴 때마다 먼 곡소리가 들린다.", { unique: !0 }),
	R("miasmaBoots", "shoes", "legend", 78, 29e4, "독안개 짚신", {
		moveSpeed: .12,
		evasion: .07,
		defense: 16
	}, "신으면 발소리가 안개에 묻힌다.", { unique: !0 }),
	R("foxQuiver", "quiver", "legend", 88, 4e5, "구미호 꼬리 전통", {
		attack: 36,
		attackSpeed: .13,
		accuracy: .08
	}, "아홉 꼬리털로 엮은 화살통.", { unique: !0 }),
	R("rakshasaCrown", "helmet", "legend", 98, 54e4, "나찰왕의 뿔관", {
		defense: 40,
		maxHp: 440,
		attack: 22
	}, "부러진 뿔에서 아직 열기가 난다.", { unique: !0 }),
	R("uForestBow", "weapon", "unique", 10, 24e3, "숲지기의 뿔활", {
		attack: 28,
		critChance: .08,
		attackSpeed: .1
	}, "검은 염소의 뿔로 만들어 숲이 주인을 알아본다.", { unique: !0 }),
	R("uFieldArmor", "armor", "unique", 21, 52e3, "우왕의 가죽 갑주", {
		defense: 26,
		maxHp: 250,
		attack: 6
	}, "어떤 뿔도 뚫지 못한 우왕의 가죽.", { unique: !0 }),
	R("uValleyGloves", "gloves", "unique", 31, 88e3, "안개 표범의 발톱", {
		attackSpeed: .15,
		critChance: .08,
		attack: 16,
		defense: 8
	}, "안개처럼 다가가 번개처럼 할퀸다.", { unique: !0 }),
	R("uBlackwoodHelm", "helmet", "unique", 41, 13e4, "산군의 두개 투구", {
		defense: 24,
		maxHp: 240,
		critChance: .05
	}, "쓰면 뭇짐승이 길을 비킨다.", { unique: !0 }),
	R("uStrongholdCharm", "necklace", "unique", 51, 19e4, "녹림의 호부", {
		attack: 22,
		maxMp: 130,
		mpRegen: 4,
		critChance: .09
	}, "녹림을 호령하던 총두령의 신표.", { unique: !0 }),
	R("uCoastQuiver", "quiver", "unique", 61, 26e4, "승전의 전통", {
		attack: 32,
		attackSpeed: .13,
		accuracy: .08,
		critChance: .03
	}, "적장을 물리친 궁수에게만 내리는 화살통.", { unique: !0 }),
	R("uGravesShoes", "shoes", "unique", 71, 34e4, "수호령의 철혜", {
		moveSpeed: .13,
		evasion: .06,
		defense: 24,
		maxHp: 160
	}, "무덤을 지키며 천 년을 걸은 쇠신.", { unique: !0 }),
	R("uValeRing", "ring", "unique", 81, 45e4, "이무기의 여의주", {
		attack: 38,
		critChance: .1,
		penetration: .09
	}, "승천하지 못한 한이 푸르게 맺혔다.", { unique: !0 }),
	R("uGhostwoodBow", "weapon", "unique", 90, 62e4, "도깨비 대왕의 요술활", {
		attack: 172,
		critChance: .12,
		attackSpeed: .12,
		accuracy: .06
	}, "쏠 때마다 도깨비불이 터진다.", {
		unique: !0,
		appearanceId: "flameBow",
		weaponEffect: "flameBurst"
	}),
	R("uHellBow", "weapon", "unique", 100, 9e5, "명부의 심판", {
		attack: 196,
		critChance: .15,
		attackSpeed: .13,
		penetration: .08
	}, "원귀의 군주가 지옥문을 열 때 쓰던 활.", {
		unique: !0,
		appearanceId: "tigerBow",
		weaponEffect: "tigerFang"
	})
], ur = [
	{
		id: "t2",
		level: 12,
		name: "도깨비골",
		price: 900
	},
	{
		id: "t3",
		level: 22,
		name: "안개골",
		price: 3200
	},
	{
		id: "t4",
		level: 32,
		name: "흑림",
		price: 8500
	},
	{
		id: "t5",
		level: 42,
		name: "산사",
		price: 18e3
	},
	{
		id: "t6",
		level: 52,
		name: "수군",
		price: 3e4
	},
	{
		id: "t7",
		level: 62,
		name: "왕릉",
		price: 46e3
	},
	{
		id: "t8",
		level: 72,
		name: "귀문",
		price: 66e3
	},
	{
		id: "t9",
		level: 82,
		name: "귀곡",
		price: 9e4
	},
	{
		id: "t10",
		level: 92,
		name: "명부",
		price: 12e4
	}
], dr = [
	{
		grade: "common",
		prefix: "낡은",
		power: 1,
		price: .3,
		delay: 0
	},
	{
		grade: "uncommon",
		prefix: "단단한",
		power: 1.25,
		price: .6,
		delay: 1
	},
	{
		grade: "rare",
		prefix: "정교한",
		power: 1.6,
		price: 1.7,
		delay: 2
	},
	{
		grade: "hero",
		prefix: "명장의",
		power: 2.1,
		price: 5,
		delay: 4
	},
	{
		grade: "legend",
		prefix: "천하제일",
		power: 2.7,
		price: 14,
		delay: 6
	},
	{
		grade: "mythic",
		prefix: "하늘이 내린",
		power: 3.6,
		price: 40,
		delay: 8
	}
], ei = {
	weapon: {
		noun: "각궁",
		stats: (e) => ({
			attack: 3 + e * .55,
			critChance: .02
		})
	},
	quiver: {
		noun: "전통",
		stats: (e) => ({
			attack: 1 + e * .12,
			accuracy: .025,
			attackSpeed: .03
		})
	},
	helmet: {
		noun: "투구",
		stats: (e) => ({
			defense: 1 + e * .12,
			maxHp: 6 + e * 1.3
		})
	},
	armor: {
		noun: "찰갑",
		stats: (e) => ({
			defense: 2 + e * .22,
			maxHp: 10 + e * 2.2
		})
	},
	gloves: {
		noun: "비갑",
		stats: (e) => ({
			attackSpeed: .04,
			critChance: .015,
			defense: 1 + e * .05
		})
	},
	shoes: {
		noun: "목화",
		stats: (e) => ({
			moveSpeed: .035,
			evasion: .015,
			defense: 1 + e * .05
		})
	},
	necklace: {
		noun: "목걸이",
		stats: (e) => ({
			maxMp: 6 + e * .8,
			mpRegen: .2 + e * .02,
			attack: e * .05
		})
	},
	ring: {
		noun: "가락지",
		stats: (e) => ({
			critChance: .025,
			attack: 1 + e * .1,
			penetration: .015
		})
	}
}, ti = /* @__PURE__ */ new Set([
	"attackSpeed",
	"accuracy",
	"critChance",
	"moveSpeed",
	"evasion",
	"penetration"
]), ni = ur.flatMap((e) => dr.flatMap(({ grade: t, prefix: n, power: r, price: i, delay: a }) => L.map((o) => {
	let { noun: s, stats: c } = ei[o], l = e.level + a, u = Object.fromEntries(Object.entries(c(e.level)).map(([e, t]) => [e, ti.has(e) ? Math.round(t * r * 1e3) / 1e3 : Math.max(1, Math.round(t * r))]));
	u.mpRegen &&= Math.round(c(e.level).mpRegen * r * 10) / 10;
	let d = Math.round(e.price * i * (o === "weapon" || o === "armor" ? 1.3 : 1) / 10) * 10;
	return R(`${e.id}_${o}_${t}`, o, t, l, d, `${n} ${e.name} ${s}`, u, `${e.name}에서 쓰이던 ${s}.`);
}))), ri = [
	[
		"bow1",
		"sword1",
		"무쇠 환도",
		"대장간에서 흔히 벼리는 무쇠 칼."
	],
	[
		"bow2",
		"sword2",
		"흑피 환도",
		"검은 물소 가죽으로 자루를 감았다."
	],
	[
		"bow3",
		"sword3",
		"백전노장의 환도",
		"수많은 싸움을 치른 무관이 물려준 칼."
	],
	[
		"bow4",
		"sword4",
		"범 이빨 장검",
		"칼코등이에 큰 범의 송곳니를 박았다."
	],
	[
		"bow5",
		"sword5",
		"척준경의 검",
		"홀로 적진을 가른 무장의 이름이 깃든 검."
	],
	[
		"bow6",
		"sword6",
		"해모수의 용광검",
		"해를 품은 듯 스스로 빛나는 검."
	],
	[
		"longbow1",
		"longsword1",
		"초보자 장검",
		"칼을 처음 잡는 이에게 알맞은 가벼운 검."
	],
	[
		"longbow15",
		"longsword15",
		"산적 토벌 장검",
		"관아에서 산적을 치러 가는 군졸에게 내준 검."
	],
	[
		"longbow25",
		"longsword25",
		"안개 계곡 장검",
		"안개를 베어 길을 연다."
	],
	[
		"longbow40",
		"longsword40",
		"산군의 장검",
		"산군의 숲을 지키던 검객이 남긴 검."
	],
	[
		"longbow50",
		"longsword50",
		"나찰의 장검",
		"나찰의 뿔로 자루를 깎았다."
	],
	[
		"quiver1",
		"scabbard1",
		"가죽 칼집",
		"거친 소가죽으로 만든 칼집."
	],
	[
		"quiver2",
		"scabbard2",
		"자작나무 칼집",
		"가볍고 물에 젖지 않는다."
	],
	[
		"quiver3",
		"scabbard3",
		"어피 칼집",
		"상어 껍질을 입혀 칼이 매끄럽게 뽑힌다."
	],
	[
		"quiver4",
		"scabbard4",
		"번개 맞은 대추나무 칼집",
		"벼락 맞은 나무는 삿된 것을 쫓는다."
	],
	[
		"flameBow",
		"flameSword",
		"폭염의 장검",
		"꺼지지 않는 불씨를 품어 칼날이 늘 타오른다."
	],
	[
		"whiteTigerBow",
		"whiteTigerSword",
		"백호의 장검",
		"산군이 지키던 흰 범의 뼈로 만든 검."
	],
	[
		"foxQuiver",
		"foxScabbard",
		"구미호 꼬리 칼집",
		"아홉 꼬리털로 엮은 칼집."
	],
	[
		"uForestBow",
		"uForestSword",
		"숲지기의 뿔검",
		"검은 염소의 뿔로 만들어 숲이 주인을 알아본다."
	],
	[
		"uCoastQuiver",
		"uCoastScabbard",
		"승전의 칼집",
		"적장을 물리친 검객에게만 내리는 칼집."
	],
	[
		"uGhostwoodBow",
		"uGhostwoodSword",
		"도깨비 대왕의 요술검",
		"벨 때마다 도깨비불이 터진다."
	],
	[
		"uHellBow",
		"uHellSword",
		"명부의 단죄",
		"원귀의 군주가 지옥문을 열 때 쓰던 검."
	]
], ii = {
	rareBow: "rareSword",
	heroBow: "heroSword",
	legendBow: "legendSword",
	flameBow: "flameSword",
	tigerBow: "tigerSword"
}, ai = ni.filter((e) => e.kind).map((e) => {
	let t = e.kind === "bow", [n, r] = t ? ["각궁", "환도"] : ["전통", "칼집"], i = t ? "weapon" : "quiver";
	return [
		e.id,
		e.id.replace(i, t ? "sword" : "scabbard"),
		e.name.replace(n, r),
		e.description.replaceAll(n, r)
	];
}), oi = [...ri, ...ai], si = new Map([...lr, ...ni].map((e) => [e.id, e])), ci = oi.map(([e, t, n, r]) => {
	let i = si.get(e);
	return {
		...i,
		id: t,
		name: n,
		description: r,
		stats: { ...i.stats },
		kind: i.kind === "bow" ? "sword" : "scabbard",
		appearanceId: i.appearanceId && (ii[i.appearanceId] ?? null)
	};
}), li = ci.filter((e) => e.id === "sword6").map((e) => ({
	...e,
	id: "chiljido",
	name: "칠지도",
	description: "일곱 갈래 날에 백제 왕실의 기운이 서린 검. 베는 자리마다 청금색 빛이 남는다.",
	stats: { ...e.stats },
	appearanceId: "chiljido",
	unique: !0
})), ui = lr.filter((e) => e.id === "bow6").map((e) => ({
	...e,
	id: "taejoBow",
	name: "태조의 궁",
	description: "금빛 용을 새기고 청옥을 물린 각궁. 나라를 연 임금의 기개가 화살마다 금빛으로 이어진다.",
	stats: { ...e.stats },
	appearanceId: "taejoBow",
	unique: !0
})), di = { swordsman: new Map([...oi.map(([e, t]) => [e, t]), ...Object.entries({
	heavyShot: "flash",
	volley: "chainBlade",
	waterGuard: "ironWall",
	calmMind: "swordAura",
	skyStep: "ironWall",
	insight: "swordAura",
	fullMoon: "crescent",
	arhat: "crescent",
	swiftHand: "muhyeong",
	armorBreak: "chainBlade"
}).map(([e, t]) => [`book_${e}`, `book_${t}`])]) }, ea = (e, t) => di[t]?.get(e) ?? e;
function ta(e, t) {
	if (e.type === "book") return F[e.skill].category === t;
	if (e.type !== "equipment" || !e.kind) return !0;
	let n = lt[t];
	return n.playable && Object.values(n.gear).includes(e.kind);
}
var na = {
	heavyShot: {
		price: 90,
		grade: "common"
	},
	volley: {
		price: 130,
		grade: "common"
	},
	waterGuard: {
		price: 160,
		grade: "common"
	},
	calmMind: {
		price: 180,
		grade: "common"
	},
	skyStep: {
		price: 420,
		grade: "uncommon"
	},
	insight: {
		price: 460,
		grade: "uncommon"
	},
	fullMoon: {
		price: 700,
		grade: "rare"
	},
	arhat: {
		price: 850,
		grade: "rare"
	},
	swiftHand: {
		price: 1600,
		grade: "rare"
	},
	armorBreak: {
		price: 2400,
		grade: "rare"
	},
	flash: {
		price: 90,
		grade: "common"
	},
	chainBlade: {
		price: 130,
		grade: "common"
	},
	ironWall: {
		price: 160,
		grade: "uncommon"
	},
	swordAura: {
		price: 460,
		grade: "rare"
	},
	crescent: {
		price: 700,
		grade: "rare"
	},
	muhyeong: {
		price: 1600,
		grade: "rare"
	}
}, ra = tr.map((e) => ({
	id: `book_${e}`,
	type: "book",
	maxStack: 99,
	skill: e,
	...na[e],
	level: F[e].unlockCondition.level,
	name: `${F[e].skillName} 비법서`,
	description: `펼쳐 읽으면 ${or(F[e].skillName)} 영구히 익힌다.`
})), ia = "resetPill", aa = (e, t, n, r, i, a, o) => ({
	id: e,
	type: "consumable",
	grade: r > 1 ? "uncommon" : "common",
	level: r,
	price: i,
	name: a,
	maxStack: 999,
	restore: {
		stat: t,
		rate: n
	},
	description: `${o} 최대 ${t.toUpperCase()}의 ${Math.round(n * 100)}%를 채운다.`
}), oa = [
	aa("hpPotion", "hp", .4, 1, 12, "HP 회복약", "약초를 달인 탕약."),
	aa("mpPotion", "mp", .5, 1, 14, "MP 회복약", "솔잎과 이슬로 빚었다."),
	aa("hpPotion2", "hp", .7, 191, 60, "산삼탕", "깊은 산의 삼을 오래 고았다."),
	aa("mpPotion2", "mp", .85, 191, 66, "백화 청명주", "백 가지 꽃으로 빚은 맑은 술."),
	{
		id: ia,
		type: "consumable",
		grade: "rare",
		level: 1,
		price: 2e4,
		name: "환골탈태단",
		maxStack: 999,
		restore: null,
		description: "몸의 기운을 처음으로 되돌리는 단약. 투자한 스텟 포인트를 모두 돌려받는다."
	}
], z = (e, t, n, r, i, a = !1) => ({
	id: e,
	type: "material",
	grade: t,
	level: 1,
	price: n,
	name: r,
	description: i,
	keep: a,
	maxStack: 9999
}), sa = [
	z("hide", "common", 12, "짐승 가죽", "질기고 따뜻한 가죽. 상점에 팔 수 있다."),
	z("soulBead", "common", 22, "원혼의 구슬", "차가운 빛이 맴돈다. 상점에 팔 수 있다."),
	z("horn", "uncommon", 48, "도깨비 뿔 조각", "두드리면 맑은 소리가 난다. 상점에 팔 수 있다."),
	z("starIron", "rare", 380, "운철 조각", "하늘에서 떨어진 쇠. 훗날 장비 강화에 쓰이므로 팔 수 없다.", !0),
	z("banditTag", "common", 30, "산적의 호패", "이름이 긁혀 나간 나무패. 상점에 팔 수 있다."),
	z("venomSac", "common", 60, "독주머니", "약재상이 비싸게 쳐준다. 상점에 팔 수 있다."),
	z("fiendClaw", "uncommon", 110, "흉수의 발톱", "쇠도 가르는 발톱. 상점에 팔 수 있다."),
	z("templeShard", "uncommon", 170, "금 간 풍경", "바람이 없어도 울린다. 상점에 팔 수 있다."),
	z("softFur", "common", 7, "작은 짐승의 털", "솜 대신 옷에 넣는다. 상점에 팔 수 있다."),
	z("feather", "common", 26, "날카로운 깃털", "화살 깃으로 쓴다. 상점에 팔 수 있다."),
	z("wakoTag", "common", 72, "왜구의 목패", "관아에 가져가면 토벌의 증거가 된다. 상점에 팔 수 있다."),
	z("foxBead", "uncommon", 260, "여우 구슬", "손에 쥐면 달콤한 목소리가 들린다. 상점에 팔 수 있다."),
	z("deathScroll", "uncommon", 320, "명부 조각", "누군가의 이름이 반쯤 지워져 있다. 상점에 팔 수 있다."),
	z("beastCore", "rare", 520, "준보스의 정수", "강한 기운이 엉긴 구슬. 비싸게 팔 수 있다."),
	z("lordCore", "hero", 2600, "주인의 정수", "사냥터의 주인이 남긴 기운. 아주 비싸게 팔 수 있다.")
], ca = (e) => `scroll_${e}`, la = N.map((e) => ({
	id: ca(e.id),
	type: "scroll",
	maxStack: 99,
	grade: "hero",
	level: e.level[0],
	price: 1e3 + e.level[1] * 12,
	keep: !0,
	zone: e.id,
	boss: e.lord.type,
	name: `보스소환주문서: ${e.name}`,
	description: `${e.name}에서 펼치면 ${or(M[e.lord.type].name)} 불러낸다. 한 장에 한 번만 쓸 수 있다.`
})), B = new Map([
	...lr,
	...ni,
	...ci,
	...li,
	...ui,
	...ra,
	...oa,
	...la,
	...sa
].map((e) => [e.id, e]));
function V(e) {
	let t = B.get(e);
	if (!t) throw Error(`없는 아이템: ${e}`);
	return t;
}
var ua = .3, da = (e, t = 0, n = !1) => e.keep || n ? "never" : t > 0 || e.type === "book" || !["common", "uncommon"].includes(e.grade) ? "precious" : "normal", 
// src/data/enhance.ts
eo = [
	{
		chance: 1,
		breaks: !1,
		gold: .03,
		iron: 1
	},
	{
		chance: 1,
		breaks: !1,
		gold: .04,
		iron: 1
	},
	{
		chance: 1,
		breaks: !1,
		gold: .05,
		iron: 2
	},
	{
		chance: .7,
		breaks: !0,
		gold: .07,
		iron: 3
	},
	{
		chance: .7,
		breaks: !0,
		gold: .09,
		iron: 3
	},
	{
		chance: .7,
		breaks: !0,
		gold: .11,
		iron: 4
	},
	{
		chance: .4,
		breaks: !0,
		gold: .14,
		iron: 5
	}
];
eo.length;
var to = [
	0,
	.03,
	.06,
	.09,
	.12,
	.15,
	.18,
	.22,
	.26,
	.3,
	.4
], no = /* @__PURE__ */ new Set([
	"attack",
	"defense",
	"maxHp",
	"maxMp",
	"mpRegen"
]), ro = 50, io = (e) => to[Math.max(0, Math.min(e, to.length - 1))], ao = (e) => e <= 300 ? .5 : e <= 700 ? 1 : 1.5;
function oo({ itemId: e, enhancementLevel: t }) {
	let n = V(e), r = eo[t];
	if (n.type !== "equipment" || !r || t >= n.enhancementMaxLevel) return null;
	let i = t + 1;
	return {
		to: i,
		chance: r.chance,
		breaks: r.breaks,
		gold: Math.max(ro * i, Math.round(n.price * r.gold)),
		iron: Math.ceil(r.iron * ao(n.level))
	};
}
var so = [
	"attack",
	"defense",
	"maxHp",
	"maxMp",
	"attackSpeed",
	"accuracy",
	"critChance",
	"moveSpeed",
	"mpRegen",
	"evasion",
	"penetration",
	"critDamage",
	"skillDamage",
	"comboChance",
	"healing",
	"resist"
], co = .4, lo = .8, uo = {
	critChance: .75,
	comboChance: .3,
	resist: .7
}, 
// src/characters/Inventory.ts
es = (e, t) => e.itemId === t.itemId && !!e.bound == !!t.bound && !!e.granted == !!t.granted, ts = ({ id: e, bound: t, granted: n }) => ({
	...e ? { id: e } : {},
	...t ? { bound: t } : {},
	...n ? { granted: n } : {}
});
function ns(e) {
	let t = V(e.itemId), n = 1 + io(e.enhancementLevel);
	return Object.fromEntries(Object.entries(t.stats).map(([e, t]) => [e, no.has(e) ? t * n : t]));
}
var rs = class {
	constructor() {
		this.items = [], this.equipped = Object.fromEntries(L.map((e) => [e, null])), this.nextUid = 1;
	}
	get freeSlots() {
		return 300 - this.items.length;
	}
	find(e) {
		return this.items.find((t) => t.uid === e);
	}
	countOf(e) {
		return this.items.reduce((t, n) => t + (n.itemId === e ? n.count : 0), 0);
	}
	canAdd(e, t = 1, n = {}) {
		let { maxStack: r } = V(e);
		return (r === 1 ? 0 : this.items.reduce((t, i) => t + (es(i, {
			...n,
			itemId: e
		}) ? r - i.count : 0), 0)) + this.freeSlots * r >= t;
	}
	add(e, t = 1, n = 0) {
		return this.insert({
			itemId: e,
			count: t,
			enhancementLevel: n
		}, () => this.nextUid++);
	}
	put(e) {
		let t = Object.values(this.equipped).flatMap((e) => e ?? []), n = Math.min(0, ...[...this.items, ...t].map((e) => e.uid));
		return this.insert(e, () => --n);
	}
	insert(e, t) {
		let { itemId: n, count: r, enhancementLevel: i } = e;
		if (!Number.isInteger(r) || r < 1 || !this.canAdd(n, r, e)) return !1;
		let a = V(n).maxStack, o = r;
		if (a > 1) for (let t of this.items) {
			if (!es(t, e)) continue;
			let n = Math.min(o, a - t.count);
			t.count += n, o -= n;
		}
		for (; o > 0; o -= a) this.items.push({
			uid: t(),
			itemId: n,
			count: Math.min(o, a),
			enhancementLevel: i,
			...ts(e)
		});
		return !0;
	}
	remove(e, t = 1) {
		let n = this.find(e);
		return !n || !Number.isInteger(t) || t < 1 || t > n.count ? !1 : (n.count -= t, n.count === 0 && (this.items = this.items.filter((e) => e !== n)), !0);
	}
	sort() {
		let e = [];
		for (let t of this.items) {
			let { maxStack: n } = V(t.itemId);
			for (let r of e) {
				if (n === 1 || t.count === 0 || !es(r, t) || r.count >= n) continue;
				let e = Math.min(t.count, n - r.count);
				r.count += e, t.count -= e;
			}
			t.count > 0 && e.push(t);
		}
		let t = [
			"equipment",
			"book",
			"consumable",
			"scroll",
			"material"
		], n = Object.keys(sr);
		this.items = e.map((e) => ({
			stack: e,
			def: V(e.itemId)
		})).sort((e, r) => t.indexOf(e.def.type) - t.indexOf(r.def.type) || n.indexOf(r.def.grade) - n.indexOf(e.def.grade) || r.def.level - e.def.level || (e.def.type === "equipment" && r.def.type === "equipment" ? L.indexOf(e.def.slot) - L.indexOf(r.def.slot) : 0) || e.def.name.localeCompare(r.def.name, "ko")).map(({ stack: e }) => e);
	}
	equip(e) {
		let t = this.items.findIndex((t) => t.uid === e), n = this.items[t], r = n && V(n.itemId);
		if (r?.type !== "equipment") return !1;
		let i = this.equipped[r.slot];
		return this.items.splice(t, 1, ...i ? [i] : []), this.equipped[r.slot] = n, !0;
	}
	unequip(e) {
		let t = this.equipped[e];
		return !t || this.freeSlots < 1 ? !1 : (this.equipped[e] = null, this.items.push(t), !0);
	}
	bonus() {
		let e = {};
		for (let t of L) {
			let n = this.equipped[t];
			if (!n) continue;
			let r = ns(n);
			for (let t of so) r[t] && (e[t] = (e[t] ?? 0) + r[t]);
		}
		return e;
	}
}, 
// src/characters/SkillBook.ts
is = class {
	constructor() {
		this.states = Object.fromEntries(tr.map((e) => [e, {
			isLearned: !1,
			autoUseEnabled: !0,
			mastery: 0,
			uses: 0,
			hits: 0,
			drill: 0,
			art: 0,
			cooldownLeft: 0
		}])), this.slots = [
			,
			,
			,
		].fill(null), this.passiveSlots = [
			,
			,
			,
		].fill(null);
	}
	learn(e) {
		let t = this.states[e];
		return !t.isLearned && (t.isLearned = !0, !0);
	}
	slotsFor(e) {
		return F[e].mode === "passive" ? this.passiveSlots : this.slots;
	}
	isEquipped(e) {
		return this.slotsFor(e).includes(e);
	}
	equip(e, t) {
		let n = this.slotsFor(e);
		return !(t in n) || !this.states[e].isLearned || this.isEquipped(e) ? !1 : (n[t] = e, !0);
	}
	unequip(e) {
		let t = this.slotsFor(e), n = t.indexOf(e);
		return n < 0 ? !1 : (t[n] = null, !0);
	}
	passiveBonus() {
		let e = {
			add: {},
			rate: {}
		};
		for (let t of this.passiveSlots) {
			let n = t && F[t].effect;
			if (n && n.kind === "passive") for (let r of ["add", "rate"]) for (let [i, a] of Object.entries(n[r] ?? {})) e[r][i] = (e[r][i] ?? 0) + ln(a, this.states[t].mastery);
		}
		return e;
	}
	artLevel(e) {
		return function(e, t) {
			let n = sn(e), r = 0, i = t;
			for (; r < n.length && i >= n[r];) i -= n[r++];
			return {
				index: r,
				gained: i,
				need: n[r] ?? 0
			};
		}(e, this.states[e].art).index;
	}
	artRate(e) {
		return an[e]?.rate[this.artLevel(e)] ?? 1;
	}
	useArt(e, t) {
		let n = this.states[e];
		if (!an[e] || !n.isLearned) return !1;
		let r = this.artLevel(e);
		return n.art += t, this.artLevel(e) > r;
	}
	masteryLevel(e) {
		let t = I[e];
		return t ? Math.max(function(e, t) {
			let n = 0, r = t;
			for (; n < e.length - 1 && r >= e[n].need;) r -= e[n++].need;
			return {
				index: n,
				gained: r
			};
		}(t, this.states[e].drill).index, this.artLevel(e)) : ((e) => rr.filter((t) => e >= t.from).length - 1)(this.states[e].mastery);
	}
	practice(e, t, n, r) {
		let i = this.states[e];
		i.uses += t, i.hits = Math.min(i.uses, i.hits + n), i.drill = Math.min(er(I[e]), i.drill + r);
	}
	damageRate(e) {
		let { baseDamage: t, masterDamage: n } = F[e];
		return I[e]?.[this.masteryLevel(e)].rate ?? ln([t, n], this.states[e].mastery) * this.artRate(e);
	}
	train(e, t) {
		let n = this.states[e];
		if (!n.isLearned || !(t > 0)) return 0;
		let r = n.mastery;
		return n.mastery = Math.min(100, Math.round((r + t) * 100) / 100), n.mastery - r;
	}
	startCooldown(e) {
		this.states[e].cooldownLeft = F[e].cooldown;
	}
	update(e) {
		for (let t of tr) {
			let n = this.states[t];
			n.cooldownLeft > 0 && (n.cooldownLeft = Math.max(0, n.cooldownLeft - e));
		}
	}
}, 
// src/characters/Player.ts
as = .18, os = class {
	constructor(e, t = "archer") {
		this.classId = t, this.radius = P.radius, this.facing = {
			x: 1,
			y: 1
		}, this.level = 1, this.exp = 0, this.gold = 0, this.attributes = d(), this.inventory = new rs(), this.skills = new is(), this.potionLeft = {
			hp: 0,
			mp: 0
		}, this.poison = null, this.slow = null, this.curse = null, this.shield = null, this.record = null, this.autoAttack = !0, this.attackCooldown = 0, this.skillCooldown = 0, this.castLock = 0, this.animSerial = 0, this.hitSerial = 0, this.gait = {
			dir: {
				x: 1,
				y: 1
			},
			speed: 0,
			travel: 0
		}, this.moving = !1, this.shootTimer = 0, this.usingSkill = !1, this.hitTimer = 0, this.invulnerable = 0, this.sinceHit = 1e400, this.dash = null, this.name = "", this.pos = { ...e }, this.stats = this.baseStats, this.hp = this.stats.maxHp, this.mp = this.stats.maxMp;
	}
	get maxHp() {
		return this.stats.maxHp;
	}
	get dashing() {
		return this.dash !== null;
	}
	get alive() {
		return this.hp > 0;
	}
	get anim() {
		return this.alive ? this.shootTimer > 0 ? this.usingSkill ? "skill" : "shoot" : this.hitTimer > 0 && !this.moving ? "hit" : this.moving ? "walk" : "idle" : "death";
	}
	get baseStats() {
		return ut(this.classId).stats(this.level);
	}
	get pointsLeft() {
		return l(this.level) - f(this.attributes);
	}
	refreshStats() {
		this.stats = this.computeStats(), this.hp = Math.min(this.hp, this.stats.maxHp), this.mp = Math.min(this.mp, this.stats.maxMp);
	}
	computeStats(e = this.attributes) {
		let t = this.baseStats, n = this.inventory.bonus(), { add: r, rate: i } = this.skills.passiveBonus();
		for (let e of so) t[e] = (t[e] + (n[e] ?? 0) + (r[e] ?? 0)) * (1 + (i[e] ?? 0));
		let a = ee(this.classId, e);
		for (let [e, n] of Object.entries(a.rate)) t[e] *= 1 + n;
		for (let [e, n] of Object.entries(a.add)) {
			let r = e in uo ? uo[e] : 1e400;
			t[e] = Math.max(t[e], Math.min(r, t[e] + n));
		}
		return t.maxHp = Math.round(t.maxHp), t.maxMp = Math.round(t.maxMp), t.penetration = Math.min(lo, t.penetration), t.evasion = Math.min(co, t.evasion), t;
	}
	afflict(e, { poison: t, slow: n, curse: r }) {
		let i = 1 - this.stats.resist;
		t && this.addPoison(e * i, t), n && (this.slow = {
			rate: n.rate,
			left: n.sec * i
		}), r && (this.curse = {
			rate: r.rate,
			left: r.sec * i
		});
	}
	clearAilments() {
		this.poison = null, this.slow = null, this.curse = null;
	}
	addPoison(e, { rate: t, sec: n }) {
		this.poison = {
			damage: Math.max(e * t, this.poison?.damage ?? 0),
			left: n,
			tick: this.poison?.tick ?? 1
		};
	}
	updatePoison(e) {
		let { poison: t } = this;
		if (!t || !this.alive) return 0;
		t.left -= e, t.tick -= e;
		let n = 0;
		return t.tick <= 0 && (t.tick += 1, n = Math.max(1, Math.round(t.damage)), this.hp = Math.max(0, this.hp - n), this.sinceHit = 0), t.left <= 0 && (this.poison = null), n;
	}
	restore(e, t) {
		let n = e === "hp" ? this.maxHp : this.stats.maxMp, r = Math.min(n - this[e], n * t * (e === "hp" ? 1 + this.stats.healing : 1));
		return this[e] += r, Math.round(r);
	}
	moveTo(e, t) {
		this.pos = { ...e }, this.facing = { ...t }, this.dash = null, this.clearAilments(), this.moving = !1, this.gait.speed = 0, this.invulnerable = Math.max(this.invulnerable, 2);
	}
	beginDash(e, t, n, r) {
		this.dash = {
			dir: e,
			speed: t / as,
			left: as
		}, this.invulnerable = Math.max(this.invulnerable, n), this.shootTimer = 0, this.facing = r;
	}
	updateEffects(e) {
		this.shield && (this.shield.left -= e) <= 0 && (this.shield = null), this.slow && (this.slow.left -= e) <= 0 && (this.slow = null), this.curse && (this.curse.left -= e) <= 0 && (this.curse = null);
	}
	update(e, t, n) {
		let r = { ...this.pos }, i = this.dash !== null;
		this.advance(e, t, n);
		let a = {
			x: this.pos.x - r.x,
			y: this.pos.y - r.y
		}, o = Math.hypot(a.x, a.y);
		this.gait.speed = e > 0 ? o / e : 0, o > 1e-4 && (this.gait.dir = {
			x: a.x / o,
			y: a.y / o
		}), i || (this.gait.travel = this.moving ? this.gait.travel + o : 0);
	}
	advance(e, t, n) {
		if (!this.alive) return;
		if (this.attackCooldown = Math.max(0, this.attackCooldown - e), this.skillCooldown = Math.max(0, this.skillCooldown - e), this.shootTimer = Math.max(0, this.shootTimer - e), this.hitTimer = Math.max(0, this.hitTimer - e), this.invulnerable = Math.max(0, this.invulnerable - e), this.sinceHit += e, this.castLock = Math.max(0, this.castLock - e), this.updateEffects(e), this.regenerate(e), this.dash) {
			let { dir: t, speed: r } = this.dash, i = r * Math.min(e, this.dash.left), a = Math.ceil(i / .15);
			for (let e = 0; e < a; e++) this.pos.x += t.x * i / a, this.pos.y += t.y * i / a, n.resolve(this.pos, this.radius);
			this.moving = !0, (this.dash.left -= e) <= 0 && (this.dash = null);
			return;
		}
		if (this.moving = t.x !== 0 || t.y !== 0, !this.moving) return;
		let r = this.shootTimer > 0, i = P.speed * (1 + this.stats.moveSpeed) * (r ? ut(this.classId).attackMoveRate : 1) * (1 - (this.slow?.rate ?? 0));
		this.pos.x += t.x * i * e, this.pos.y += t.y * i * e, n.resolve(this.pos, this.radius), r || (this.facing = { ...t });
	}
	regenerate(e) {
		let t = this.sinceHit >= P.outOfCombatDelay ? P.hpRegenRateOutOfCombat : P.hpRegenRate;
		this.hp = Math.min(this.maxHp, this.hp + this.maxHp * t * (1 + this.stats.healing) * e), this.mp = Math.min(this.stats.maxMp, this.mp + this.stats.mpRegen * e);
	}
	beginAttack(e, t = !1) {
		this.usingSkill = t, this.facing = { ...e }, this.shootTimer = ut(this.classId).attackTime, this.animSerial++;
	}
	get vulnerable() {
		return this.alive && this.invulnerable <= 0;
	}
	absorb(e) {
		if (!this.shield) return 0;
		let t = Math.min(this.shield.amount, e);
		return this.shield.amount -= t, this.shield.amount <= 0 && (this.shield = null), t === e && (this.invulnerable = P.invulnerableTime), t;
	}
	takeDamage(e) {
		return this.vulnerable ? (this.hp = Math.max(0, this.hp - e), this.invulnerable = P.invulnerableTime, this.hitTimer = .18, this.sinceHit = 0, this.hitSerial++, !0) : !1;
	}
	gainExp(e) {
		let t = this.level;
		for (this.exp += e; this.level < 1e3 && this.exp >= c(this.level);) this.exp -= c(this.level), this.level++;
		return this.level >= 1e3 && (this.exp = 0), this.level > t && (this.refreshStats(), this.hp = this.maxHp, this.mp = this.stats.maxMp), this.level - t;
	}
	revive(e) {
		this.clearAilments(), this.shield = null, this.dash = null, this.castLock = 0, this.refreshStats(), this.pos = { ...e }, this.facing = {
			x: 1,
			y: 1
		}, this.hp = this.maxHp, this.mp = this.stats.maxMp, this.attackCooldown = 0, this.skillCooldown = 0, this.shootTimer = 0, this.hitTimer = 0, this.invulnerable = 2, this.sinceHit = 1e400, this.moving = !1;
	}
}, 
// src/data/autoHunt.ts
ss = [
	20,
	50,
	100
], 
// src/data/potions.ts
cs = ["hp", "mp"], ls = (e) => [...B.values()].filter((t) => t.type === "consumable" && t.restore?.stat === e), 
// src/data/loot.ts
H = {
	common: .035,
	uncommon: .022,
	rare: .004,
	hero: 2e-4
}, U = {
	uncommon: .6,
	rare: .35,
	hero: .06,
	legend: .004
}, us = {
	rare: .8,
	hero: .3,
	legend: .06
}, W = {
	...us,
	mythic: .015
}, G = (e, t) => [{
	item: "hpPotion",
	chance: e
}, {
	item: "mpPotion",
	chance: t
}], K = (e, t) => ({
	item: e,
	chance: t
}), ds = {
	rabbit: {
		gear: H,
		items: [K("softFur", .35), ...G(.05, .03)]
	},
	hen: {
		gear: H,
		items: [K("feather", .2), ...G(.05, .03)]
	},
	rat: {
		gear: H,
		items: [
			K("softFur", .35),
			...G(.06, .03),
			K("book_volley", .004)
		]
	},
	pig: {
		gear: H,
		items: [
			K("hide", .3),
			...G(.07, .03),
			K("book_volley", .005),
			K("book_skyStep", .003)
		]
	},
	goat: {
		gear: H,
		items: [
			K("hide", .35),
			...G(.06, .04),
			K("book_waterGuard", .005),
			K("book_calmMind", .004)
		]
	},
	dhole: {
		gear: H,
		items: [
			K("hide", .35),
			...G(.06, .03),
			K("book_skyStep", .004)
		]
	},
	boar: {
		gear: H,
		items: [
			K("hide", .4),
			...G(.07, .03),
			K("book_waterGuard", .005)
		]
	},
	ram: {
		gear: H,
		items: [
			K("hide", .4),
			...G(.06, .04),
			K("book_calmMind", .006),
			K("starIron", .01)
		]
	},
	horse: {
		gear: H,
		items: [
			K("hide", .45),
			...G(.07, .04),
			K("book_insight", .006),
			K("starIron", .012)
		]
	},
	bull: {
		gear: H,
		items: [
			K("horn", .3),
			...G(.1, .05),
			K("book_fullMoon", .006),
			K("book_arhat", .005),
			K("starIron", .015)
		]
	},
	fox: {
		gear: H,
		items: [
			K("hide", .5),
			...G(.07, .04),
			K("book_insight", .006)
		]
	},
	wildcat: {
		gear: H,
		items: [
			K("hide", .5),
			...G(.07, .04),
			K("book_fullMoon", .005)
		]
	},
	lynx: {
		gear: H,
		items: [
			K("fiendClaw", .15),
			...G(.08, .05),
			K("book_arhat", .005),
			K("starIron", .015)
		]
	},
	leopard: {
		gear: H,
		items: [
			K("fiendClaw", .2),
			...G(.08, .05),
			K("book_swiftHand", .004),
			K("starIron", .02)
		]
	},
	eagle: {
		gear: H,
		items: [
			K("feather", .6),
			...G(.08, .05),
			K("book_swiftHand", .004),
			K("starIron", .02)
		]
	},
	wolf: {
		gear: H,
		items: [
			K("fiendClaw", .25),
			...G(.08, .05),
			K("starIron", .02)
		]
	},
	panther: {
		gear: H,
		items: [
			K("fiendClaw", .3),
			...G(.08, .05),
			K("book_swiftHand", .004),
			K("starIron", .02)
		]
	},
	bear: {
		gear: H,
		items: [
			K("fiendClaw", .4),
			...G(.1, .05),
			K("book_armorBreak", .004),
			K("starIron", .025)
		]
	},
	tigerling: {
		gear: {
			...H,
			rare: .006
		},
		items: [
			K("fiendClaw", .4),
			...G(.1, .06),
			K("starIron", .025)
		]
	},
	whiteTiger: {
		gear: {
			...H,
			rare: .006
		},
		items: [
			K("fiendClaw", .45),
			...G(.1, .06),
			K("starIron", .03)
		]
	},
	bandit: {
		gear: H,
		items: [
			K("banditTag", .45),
			...G(.09, .05),
			K("starIron", .02)
		]
	},
	thief: {
		gear: H,
		items: [
			K("banditTag", .5),
			...G(.09, .06),
			K("starIron", .02)
		]
	},
	banditArcher: {
		gear: H,
		items: [
			K("feather", .6),
			...G(.09, .06),
			K("starIron", .02)
		]
	},
	thiefAssassin: {
		gear: H,
		items: [
			K("venomSac", .35),
			...G(.09, .06),
			K("book_armorBreak", .003),
			K("starIron", .025)
		]
	},
	campGuard: {
		gear: {
			...H,
			rare: .007
		},
		items: [
			K("banditTag", .7),
			...G(.12, .08),
			K("starIron", .03)
		]
	},
	wakoSoldier: {
		gear: H,
		items: [
			K("wakoTag", .4),
			...G(.1, .06),
			K("starIron", .025)
		]
	},
	wakoArcher: {
		gear: H,
		items: [
			K("wakoTag", .4),
			...G(.1, .06),
			K("starIron", .025)
		]
	},
	ninja: {
		gear: H,
		items: [
			K("wakoTag", .4),
			...G(.1, .07),
			K("starIron", .025)
		]
	},
	armedAssassin: {
		gear: H,
		items: [
			K("venomSac", .45),
			...G(.1, .07),
			K("starIron", .025)
		]
	},
	wakoMonk: {
		gear: H,
		items: [
			K("templeShard", .25),
			...G(.1, .08),
			K("starIron", .03)
		]
	},
	samurai: {
		gear: {
			...H,
			rare: .007
		},
		items: [
			K("wakoTag", .7),
			...G(.12, .08),
			K("starIron", .035)
		]
	},
	wraith: {
		gear: H,
		items: [
			K("soulBead", .6),
			...G(.06, .1),
			K("starIron", .025)
		]
	},
	eggGhost: {
		gear: H,
		items: [
			K("soulBead", .6),
			...G(.07, .1),
			K("starIron", .025)
		]
	},
	maidenGhost: {
		gear: H,
		items: [
			K("soulBead", .7),
			...G(.07, .1),
			K("starIron", .025)
		]
	},
	nightThief: {
		gear: H,
		items: [
			K("horn", .6),
			...G(.1, .07),
			K("starIron", .03)
		]
	},
	tombGuard: {
		gear: {
			...H,
			rare: .007
		},
		items: [
			K("templeShard", .35),
			...G(.12, .08),
			K("starIron", .035)
		]
	},
	shade: {
		gear: H,
		items: [
			K("soulBead", .7),
			...G(.07, .11),
			K("starIron", .03)
		]
	},
	centipede: {
		gear: H,
		items: [
			K("venomSac", .6),
			...G(.1, .06),
			K("starIron", .03)
		]
	},
	tigerSlave: {
		gear: H,
		items: [
			K("fiendClaw", .45),
			...G(.1, .08),
			K("starIron", .03)
		]
	},
	mountainGhost: {
		gear: H,
		items: [
			K("horn", .7),
			...G(.11, .07),
			K("starIron", .035)
		]
	},
	geuseundae: {
		gear: {
			...H,
			rare: .007
		},
		items: [
			K("templeShard", .45),
			...G(.1, .1),
			K("starIron", .035)
		]
	},
	dokkaebi: {
		gear: H,
		items: [
			K("horn", .7),
			...G(.12, .06),
			K("starIron", .035)
		]
	},
	darkling: {
		gear: H,
		items: [
			K("soulBead", .8),
			...G(.08, .11),
			K("starIron", .03)
		]
	},
	gumiho: {
		gear: H,
		items: [
			K("foxBead", .3),
			...G(.1, .1),
			K("starIron", .035)
		]
	},
	demon: {
		gear: H,
		items: [
			K("horn", .8),
			...G(.11, .07),
			K("starIron", .035)
		]
	},
	dueoksini: {
		gear: {
			...H,
			rare: .008
		},
		items: [
			K("templeShard", .6),
			...G(.13, .09),
			K("starIron", .04)
		]
	},
	specter: {
		gear: H,
		items: [
			K("deathScroll", .2),
			...G(.08, .11),
			K("starIron", .035)
		]
	},
	fiend: {
		gear: H,
		items: [
			K("fiendClaw", .7),
			...G(.1, .06),
			K("starIron", .035)
		]
	},
	reaper: {
		gear: H,
		items: [
			K("deathScroll", .35),
			...G(.1, .1),
			K("starIron", .04)
		]
	},
	rakshasa: {
		gear: H,
		items: [
			K("templeShard", .6),
			...G(.12, .08),
			K("starIron", .04)
		]
	},
	guardian: {
		gear: {
			...H,
			rare: .008
		},
		items: [
			K("templeShard", .7),
			...G(.13, .09),
			K("starIron", .045)
		]
	},
	fightingCock: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("spurRing", .12),
			K("book_skyStep", .12),
			K("book_insight", .12),
			K("starIron", .3)
		]
	},
	madBeast: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("beastTusk", .12),
			K("book_insight", .12),
			K("book_fullMoon", .1),
			K("starIron", .4)
		]
	},
	eagleKing: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("venomGloves", .06),
			K("flameBow", .03),
			K("book_swiftHand", .1),
			K("starIron", .5)
		]
	},
	alphaWolf: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("flameBow", .04),
			K("book_armorBreak", .12),
			K("starIron", .6)
		]
	},
	banditChief: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("rakshasaArmor", .03),
			K("flameBow", .03),
			K("book_swiftHand", .15),
			K("starIron", .7)
		]
	},
	wakoCaptain: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("invaderHelm", .04),
			K("starIron", .8)
		]
	},
	wraithElder: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("mourningBeads", .04),
			K("starIron", .8)
		]
	},
	miasmaGhost: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("miasmaBoots", .04),
			K("starIron", .9)
		]
	},
	elderFox: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("foxQuiver", .04),
			K("starIron", .9)
		]
	},
	rakshasaKing: {
		gear: U,
		items: [
			K("beastCore", 1),
			K("rakshasaCrown", .04),
			K("starIron", 1)
		]
	},
	blackGoat: {
		gear: us,
		items: [
			K("lordCore", 1),
			K("uForestBow", .12),
			K("book_fullMoon", .25),
			K("book_arhat", .2),
			K("starIron", 1)
		]
	},
	bullKing: {
		gear: us,
		items: [
			K("lordCore", 1),
			K("uFieldArmor", .12),
			K("lordNecklace", .1),
			K("book_arhat", .3),
			K("book_swiftHand", .25),
			K("starIron", 1)
		]
	},
	leopardLord: {
		gear: us,
		items: [
			K("lordCore", 1),
			K("uValleyGloves", .12),
			K("flameBow", .08),
			K("book_armorBreak", .3),
			K("starIron", 1)
		]
	},
	sangun: {
		gear: us,
		items: [
			K("lordCore", 1),
			K("uBlackwoodHelm", .12),
			K("whiteTigerBow", .08),
			K("book_armorBreak", .3),
			K("starIron", 1)
		]
	},
	banditKing: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uStrongholdCharm", .12),
			K("guardianRing", .05),
			K("flameBow", .08),
			K("starIron", 1)
		]
	},
	wakoWarlord: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uCoastQuiver", .12),
			K("starIron", 1)
		]
	},
	ruinGuardian: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uGravesShoes", .12),
			K("starIron", 1)
		]
	},
	imugi: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uValeRing", .12),
			K("starIron", 1)
		]
	},
	dokkaebiKing: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uGhostwoodBow", .12),
			K("starIron", 1)
		]
	},
	wraithLord: {
		gear: W,
		items: [
			K("lordCore", 1),
			K("uHellBow", .12),
			K("starIron", 1)
		]
	}
}, ec = /* @__PURE__ */ new Map();
function tc(e, t) {
	let n = `${e}/${t}`, r = ec.get(n);
	return r || ec.set(n, r = function(e, t) {
		let { level: n } = M[e], r = [...B.values()].filter((e) => e.type === "equipment" && ta(e, "archer") && !e.unique && e.weaponEffect === null && e.grade === t), i = Math.max(n + 40, Math.min(...r.map((e) => e.level))), a = r.filter((e) => e.level <= i), o = Math.max(...a.map((e) => e.level));
		return a.filter((e) => e.level > Math.min(n, o) - 110);
	}(e, t)), r;
}
var nc = (e) => e.scrollChance ?? .05;
function rc(e, t, n = "archer") {
	let { items: r, gear: i } = ds[e], a = r.filter(({ chance: e }) => t() < e).map(({ item: e }) => e);
	for (let [n, r] of Object.entries(i)) {
		if (t() >= r) continue;
		let i = tc(e, n);
		i.length && a.push(i[Math.floor(t() * i.length)].id);
	}
	return a.map((e) => ea(e, n));
}
// src/data/weaponEffects.ts
var ic = {
	flameBurst: {
		name: "화염 폭발",
		description: "맞은 자리에서 불길이 터져 주위의 적까지 태운다.",
		chance: .25,
		cooldown: .8,
		effect: {
			kind: "explosion",
			radius: 2.4,
			rate: .7,
			maxTargets: 6
		}
	},
	tigerFang: {
		name: "범의 송곳니",
		description: "치명타가 터지면 범이 한 번 더 물어뜯는다.",
		chance: .6,
		cooldown: .5,
		effect: {
			kind: "critStrike",
			rate: .8
		}
	}
}, 
// src/systems/adminShop.ts
ac = /* @__PURE__ */ new Set(["chiljido", "taejoBow"]), oc = ({ itemId: e, granted: t }) => t === !0 && ac.has(e);
function sc(e, t, n) {
	return !B.has(t) || !Number.isInteger(n) || n < 1 || n > 9999 ? "invalid" : e.put({
		itemId: t,
		count: n,
		enhancementLevel: 0,
		bound: !0,
		granted: !0
	}) ? "ok" : "full";
}
// src/combat/damage.ts
var cc = .15, 
// src/systems/BossDirector.ts
lc = () => ({
	kills: 0,
	bossKills: 0,
	towardLord: 0
}), uc = {
	killSec: 150,
	hits: 3.5
}, dc = (e, t, n) => t >= M[e].level - ((e) => Math.max(30, Math.floor(e * .08)))(M[e].level) || n !== void 0 && function(e, t, n) {
	let r = M[n], { dealt: i, taken: a } = et(e, r.level), o = Math.max(t.attack * .1, t.attack - r.defense * (1 - t.penetration)) * i * 1.6 * (1 + t.attackSpeed) * (1 + t.critChance * (t.critDamage - 1)), s = Math.max(r.attack * cc, r.attack - t.defense) * a;
	return r.maxHp / o <= uc.killSec && t.maxHp / s >= uc.hits;
}(t, n, e);
function el({ midBoss: e, lord: t }, n, r, i) {
	let a = n.towardLord >= t.midBossKills && dc(t.type, r, i) ? t.type : e.type;
	return dc(a, r, i) ? a : null;
}
// src/data/fares.ts
var tl = {
	forest: 30,
	field: 150,
	valley: 200,
	blackwood: 350,
	stronghold: 450,
	coast: 500,
	graves: 550,
	wraithvale: 600,
	ghostwood: 750,
	hellgate: 800
}, nl = {
	forest: [126.965, 37.568],
	hellgate: [126.98, 37.57],
	valley: [127.95, 37.34],
	blackwood: [127.95, 37.34],
	stronghold: [127.12, 36.45],
	field: [127.15, 35.82],
	coast: [128.6, 35.87],
	graves: [125.71, 38.04],
	wraithvale: [125.75, 39.03],
	ghostwood: [127.53, 39.92]
}, rl = [
	{
		id: "near",
		name: "가까움",
		upTo: 150,
		times: 1
	},
	{
		id: "middle",
		name: "보통",
		upTo: 300,
		times: 2
	},
	{
		id: "far",
		name: "멂",
		upTo: 1e400,
		times: 3
	}
], il = (e, t) => tl[t] * ((e, t) => rl.find((n) => function(e, t) {
	let n = Math.PI / 180, [[r, i], [a, o]] = [nl[e], nl[t]];
	return 6371 * Math.hypot((a - r) * n * Math.cos((i + o) / 2 * n), (o - i) * n);
}(e, t) < n.upTo))(e, t).times;
// src/systems/actions.ts
function al(e, t, n = !1) {
	let r = e.inventory.find(t);
	if (!r) return "invalid";
	if (!e.alive) return "dead";
	let i = V(r.itemId);
	if (!ta(i, e.classId)) return "class";
	if (e.level < i.level && !n && !oc(r)) return "level";
	switch (i.type) {
		case "equipment": return e.inventory.equip(t), e.refreshStats(), e.record?.(["use", t]), "ok";
		case "book": return e.skills.learn(i.skill) ? (e.inventory.remove(t), e.record?.(["use", t]), "ok") : "learned";
		case "consumable": {
			if (!i.restore) return "invalid";
			let { stat: n, rate: r } = i.restore;
			return e[n] >= (n === "hp" ? e.maxHp : e.stats.maxMp) ? "useless" : (e.restore(n, r), e.inventory.remove(t), e.potionLeft[n] = 5, e.record?.(["drink", t]), "ok");
		}
		case "scroll":
		case "material": return "invalid";
	}
}
// src/data/shop.ts
var ol = [
	"common",
	"uncommon",
	"rare"
];
function sl(e, t) {
	return [...B.values()].filter((n) => n.type === "equipment" && ta(n, "archer") && !n.unique && n.grade === e && n.level >= t).map((e) => e.id);
}
var cl = {
	equipment: [
		"longbow1",
		"bow1",
		"longbow15",
		"longbow25",
		"longbow40",
		"longbow50",
		"quiver1",
		"helmet1",
		"armor1",
		"gloves1",
		"shoes1",
		"necklace1",
		"ring1",
		...sl("common", 101)
	],
	book: [
		"book_heavyShot",
		"book_volley",
		"book_waterGuard",
		"book_calmMind"
	],
	goods: [
		"hpPotion",
		"mpPotion",
		"hpPotion2",
		"mpPotion2",
		ia
	]
}, q = {
	refreshMs: 18e5,
	count: {
		equipment: 4,
		book: 1,
		goods: 1
	},
	priceRate: [.9, 1.25],
	pool: {
		equipment: [
			...[
				"bow2",
				"quiver2",
				"helmet2",
				"armor2",
				"gloves2",
				"shoes2",
				"necklace2",
				"ring2"
			].map((e) => ({
				item: e,
				weight: 10
			})),
			...[
				"bow3",
				"quiver3",
				"helmet3",
				"armor3",
				"gloves3",
				"shoes3",
				"necklace3",
				"ring3"
			].map((e) => ({
				item: e,
				weight: 7
			})),
			...sl("uncommon", 101).filter((e) => !e.startsWith("longbow")).map((e) => ({
				item: e,
				weight: 3
			})),
			...sl("rare", 101).filter((e) => !e.startsWith("longbow")).map((e) => ({
				item: e,
				weight: 1.6
			}))
		],
		book: [
			{
				item: "book_skyStep",
				weight: 10
			},
			{
				item: "book_insight",
				weight: 10
			},
			{
				item: "book_fullMoon",
				weight: 6
			},
			{
				item: "book_arhat",
				weight: 6
			},
			{
				item: "book_swiftHand",
				weight: 4
			},
			{
				item: "book_armorBreak",
				weight: 3
			}
		],
		goods: [{
			item: "starIron",
			weight: 1
		}]
	}
}, ll = (e, t) => [...new Set(cl[e].map((e) => ea(e, t)))], 
// src/systems/save.ts
ul = 1e12, dl = (e, { uses: t, hits: n, drill: r }) => I[e] ? {
	uses: t,
	hits: n,
	drill: r
} : {};
function eu({ classId: e, skills: t }) {
	let n = nr(e).filter((e) => t.states[e].art > 0).map((e) => [e, t.states[e].art]);
	return n.length ? { arts: Object.fromEntries(n) } : {};
}
var J = (e) => typeof e == "object" && !!e && !Array.isArray(e), tu = (e) => Array.isArray(e) ? e : [], nu = (e, t, n, r) => typeof e == "number" && Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r, Y = (e, t, n, r) => Math.floor(nu(e, t, n, r));
function ru(e) {
	let t = J(e) && typeof e.itemId == "string" ? B.get(e.itemId) : void 0;
	if (!t || !J(e)) return null;
	let n = t.type === "equipment", r = n ? 1 : Y(e.count, 0, t.maxStack, 1);
	return r < 1 ? null : {
		itemId: t.id,
		count: r,
		enhancementLevel: n ? Y(e.enhancementLevel, 0, t.enhancementMaxLevel, 0) : 0
	};
}
function iu(e, t) {
	e.name = typeof t.name == "string" ? t.name.slice(0, 20) : "", e.level = Y(t.level, 1, 1e3, 1), e.exp = Y(t.exp, 0, Math.max(0, c(e.level) - 1), 0), e.attributes = function(e, t) {
		if (typeof e != "object" || !e) return !1;
		let n = e;
		return u.every((e) => Number.isSafeInteger(n[e]) && n[e] >= 0) && f(n) <= l(Math.min(t, 1e3));
	}(t.attributes, e.level) ? ne(t.attributes) : d(), e.gold = Y(t.gold, 0, ul, 0);
	let { inventory: n, skills: r } = e, i = J(t.equipped) ? t.equipped : {};
	for (let e of L) {
		let t = ru(i[e]);
		t && B.get(t.itemId).slot === e && (n.add(t.itemId, 1, t.enhancementLevel), n.equip(n.items[0].uid));
	}
	for (let e of tu(t.inventory).slice(0, 300)) {
		let t = ru(e);
		t && n.add(t.itemId, t.count, t.enhancementLevel);
	}
	let a = J(t.skills) ? t.skills : {}, o = J(t.arts) ? t.arts : {}, s = nr(e.classId);
	for (let e of s) {
		let t = a[e];
		if (!J(t)) continue;
		r.states[e].isLearned = t.isLearned === !0, r.states[e].art = t.isLearned === !0 && an[e] ? Y(o[e], 0, 2 ** 53 - 1, 0) : 0, r.states[e].autoUseEnabled = t.autoUseEnabled !== !1;
		let n = I[e];
		if (r.states[e].mastery = t.isLearned === !0 && !n ? nu(t.mastery, 0, 100, 0) : 0, !n || t.isLearned !== !0) continue;
		let i = Y(t.uses, 0, 2 ** 53 - 1, 0);
		Object.assign(r.states[e], {
			uses: i,
			hits: Y(t.hits, 0, i, 0),
			drill: Y(t.drill, 0, Math.min(i, er(n)), 0)
		});
	}
	for (let [e, n] of [["slots", r.slots], ["passiveSlots", r.passiveSlots]]) tu(t[e]).slice(0, 3).forEach((e, t) => {
		s.includes(e) && r.slotsFor(e) === n && r.equip(e, t);
	});
	J(t.auto) && typeof t.auto.autoAttack == "boolean" && (e.autoAttack = t.auto.autoAttack), (
	// src/systems/DevShop.ts
	function(e) {
		let { inventory: t } = e, n = !1;
		for (let r of L) {
			let i = t.equipped[r];
			i && V(i.itemId).level > e.level && t.unequip(r) && (n = !0);
		}
		n && e.refreshStats();
	})(e), e.refreshStats(), e.hp = e.maxHp, e.mp = e.stats.maxMp;
}
function au(e, t) {
	let n = J(t) ? t : {};
	e.random = tu(n.random).flatMap((e) => {
		if (!J(e) || !(e.tab in q.pool) || !ol.includes(B.get(e.itemId)?.grade)) return [];
		let t = Y(e.price, 1, ul, B.get(e.itemId).price);
		return [{
			tab: e.tab,
			itemId: e.itemId,
			price: t,
			sold: e.sold === !0
		}];
	}), e.nextRefresh = e.random.length ? nu(n.nextRefresh, 0, 2 ** 53 - 1, 0) : 0;
}
// src/systems/Shop.ts
var ou = class {
	constructor(e, t, n = Date.now) {
		this.player = e, this.rand = t, this.now = n, this.random = [], this.nextRefresh = 0, this.askServer = null;
	}
	refresh() {
		let e = this.now();
		return this.askServer ? (e >= this.nextRefresh && this.askServer(), !1) : (this.nextRefresh = Math.min(this.nextRefresh, e + q.refreshMs), e < this.nextRefresh ? !1 : (this.nextRefresh = e + q.refreshMs, this.random = Object.keys(q.pool).flatMap((e) => this.pick(e)), !0));
	}
	pick(e) {
		let t = function(e, t) {
			let n = /* @__PURE__ */ new Map();
			for (let { item: r, weight: i } of q.pool[e]) n.set(ea(r, t), (n.get(ea(r, t)) ?? 0) + i);
			return [...n].map(([e, t]) => ({
				item: e,
				weight: t
			}));
		}(e, this.player.classId), [n, r] = q.priceRate, i = [];
		for (; i.length < q.count[e] && t.length > 0;) {
			let a = this.rand() * t.reduce((e, t) => e + t.weight, 0), o = t.findIndex((e) => (a -= e.weight) < 0), [{ item: s }] = t.splice(o < 0 ? t.length - 1 : o, 1);
			i.push({
				tab: e,
				itemId: s,
				price: Math.round(V(s).price * (n + this.rand() * (r - n))),
				sold: !1
			});
		}
		return i;
	}
	offers(e) {
		return {
			fixed: ll(e, this.player.classId).map((e) => ({
				itemId: e,
				price: V(e).price,
				index: null,
				sold: !1
			})),
			random: this.random.flatMap((t, n) => t.tab === e ? [{
				itemId: t.itemId,
				price: t.price,
				index: n,
				sold: t.sold
			}] : [])
		};
	}
	check(e, t = 1) {
		let { player: n } = this;
		if (!Number.isInteger(t) || t < 1) return "invalid";
		if (e.index === null) {
			if (!Object.keys(q.pool).some((t) => ll(t, n.classId).includes(e.itemId))) return "invalid";
		} else {
			let n = this.random[e.index];
			if (!n || n.itemId !== e.itemId || n.price !== e.price || t !== 1) return "invalid";
			if (n.sold) return "sold";
		}
		let r = V(e.itemId), i = e.index === null ? r.price : e.price;
		return r.type === "book" && n.skills.states[r.skill].isLearned ? "learned" : n.gold < i * t ? "gold" : n.inventory.canAdd(e.itemId, t) ? "ok" : "full";
	}
	buy(e, t = 1) {
		let n = this.check(e, t);
		if (n !== "ok") return n;
		let r = e.index === null ? V(e.itemId).price : e.price;
		return this.player.inventory.add(e.itemId, t), this.player.gold -= r * t, e.index !== null && (this.random[e.index].sold = !0), this.player.record?.([
			"buy",
			e.itemId,
			e.price,
			e.index,
			t
		]), "ok";
	}
	sell(e, t = 1) {
		let n = this.trade(e, t);
		return n > 0 && this.player.record?.([
			"sell",
			e,
			t
		]), n;
	}
	trade(e, t) {
		let n = this.player.inventory.find(e);
		if (!n || n.granted || V(n.itemId).keep) return 0;
		let r = ((e) => Math.max(1, Math.floor(e.price * ua)))(V(n.itemId)) * t;
		return this.player.inventory.remove(e, t) ? (this.player.gold += r, r) : 0;
	}
	sellMany(e, t = !1) {
		let { inventory: n } = this.player;
		if (e.length === 0 || new Set(e.map((e) => e.uid)).size !== e.length) return null;
		for (let { uid: r, count: i } of e) {
			let e = n.find(r);
			if (!e || !Number.isInteger(i) || i < 1 || i > e.count) return null;
			let a = da(V(e.itemId), e.enhancementLevel, e.granted);
			if (a === "never" || a === "precious" && !t) return null;
		}
		let [r, i] = [0, 0];
		for (let { uid: t, count: n } of e) r += this.trade(t, n), i += n;
		return this.player.record?.([
			"sells",
			e.map((e) => [e.uid, e.count]),
			t
		]), {
			gold: r,
			count: i
		};
	}
}, 
// src/online/growth.ts
su = {
	archer: 15,
	swordsman: 15
}, X = (e, t) => (Number.isSafeInteger(t) ? t : 0) < (su[e] ?? 0), cu = 10, lu = 15, uu = 6e4, du = .6, ed = 1.6, Z = {
	start: 60,
	normal: 6,
	boss: 60,
	max: 600
}, td = 200, nd = (e) => ({
	seed: e,
	no: 0,
	used: {},
	ground: [],
	boss: rd(),
	credit: cu,
	train: {},
	loose: {}
}), rd = () => ({
	active: null,
	kills: 0,
	due: !1,
	cooledFrom: 0
});
function id(e) {
	let [t, n] = [0xdeadbeef, 0x41c6ce57];
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), 4294967296 * (2097151 & n) + (t >>> 0);
}
function ad(e, t, n, r, i) {
	let { rank: a, gold: [o, s] } = M[t], c = o + Math.floor(i() * (s - o + 1)), l = rc(t, i, r);
	return a === "midboss" && i() < nc(n) && l.push(ca(n.id)), {
		id: e,
		gold: c,
		items: l,
		boss: a === "normal" && i() < n.midBoss.chance
	};
}
function od(e, t, n, { gold: r, items: i }) {
	let a = M[e].rank === "normal" ? 1 : 8;
	return [
		["exp", ot(n, t, e)],
		...Array.from({ length: a }, (e, t) => ["gold", Math.floor(r / a) + +(t < r % a)]),
		...i.map((e) => ["item", e])
	];
}
var sd = (e) => ({
	uid: e.uid,
	itemId: e.itemId,
	count: e.count,
	enhancementLevel: e.enhancementLevel,
	...ts(e)
}), cd = ({ nextRefresh: e, random: t }) => ({
	nextRefresh: e,
	random: t.map((e) => ({ ...e }))
});
function ld({ player: e, shop: t, progress: n, previousZone: r, unlocked: i }, a) {
	let { inventory: o, skills: s } = e;
	return {
		level: e.level,
		exp: e.exp,
		gold: e.gold,
		attributes: { ...e.attributes },
		inventory: o.items.map(sd),
		equipped: Object.fromEntries(L.map((e) => [e, o.equipped[e] && sd(o.equipped[e])])),
		nextUid: o.nextUid,
		skills: Object.fromEntries(nr(e.classId).map((e) => [e, {
			isLearned: s.states[e].isLearned,
			mastery: s.states[e].mastery,
			...dl(e, s.states[e])
		}])),
		...eu(e),
		slots: [...s.slots],
		passiveSlots: [...s.passiveSlots],
		zone: a,
		previousZone: r,
		unlocked: N.map((e) => e.id).filter((e) => i.has(e)),
		progress: Object.fromEntries(N.map(({ id: e }) => [e, { ...n[e] }])),
		shop: cd(t)
	};
}
function ud(e, t) {
	let n = J(e.skills) ? e.skills : {}, r = Object.fromEntries(Object.entries(t.skills).map(([e, t]) => [e, {
		autoUseEnabled: !0,
		...J(n[e]) ? n[e] : {},
		...t
	}])), { arts: i, ...a } = e;
	return {
		...a,
		...t,
		skills: r
	};
}
function dd(e, t) {
	if (!J(t)) return e;
	let [n, r, i] = [
		t.auto,
		t.potions,
		t.autoUse
	].map((e) => J(e) ? e : {}), a = J(e.skills) ? e.skills : {};
	return {
		...e,
		auto: {
			...J(e.auto) ? e.auto : {},
			...((e, t) => Object.fromEntries(t.filter((t) => typeof e[t] == "boolean").map((t) => [t, e[t]])))(n, [
				"returnToAnchor",
				"bossPriority",
				"bossRetreat",
				"autoAttack"
			]),
			...ss.some((e) => e === n.huntingRadius) ? { huntingRadius: n.huntingRadius } : {}
		},
		potions: {
			...J(e.potions) ? e.potions : {},
			...Object.fromEntries(cs.flatMap((e) => {
				let t = r[e];
				return J(t) && typeof t.on == "boolean" && ls(e).some((e) => e.id === t.item) ? [[e, {
					on: t.on,
					item: t.item
				}]] : [];
			}))
		},
		skills: Object.fromEntries(Object.entries(a).map(([e, t]) => [e, typeof i[e] == "boolean" && J(t) ? {
			...t,
			autoUseEnabled: i[e]
		} : t]))
	};
}
var ef = class {
	constructor(e, t, n, r) {
		this.play = e, this.classId = t, this.zone = n, this.rand = r;
	}
	at(e, t) {
		return ad(t, e, this.zone(), this.classId, (
		// src/systems/math.ts
		function(e) {
			let t = e >>> 0;
			return () => {
				t = t + 0x6d2b79f5 >>> 0;
				let e = t;
				return e = Math.imul(e ^ e >>> 15, e | 1), (((e ^= e + Math.imul(e ^ e >>> 7, e | 61)) ^ e >>> 14) >>> 0) / 4294967296;
			};
		})(id(`${this.play.seed}/${e}/${t}`)));
	}
	take(e, t) {
		let n = this.play.used[e] ??= [0, []];
		if (!Number.isInteger(t) || t < n[0] || t >= n[0] + 40 || n[1].includes(t)) return null;
		let r = this.at(e, t);
		for (n[1].push(t); n[1].includes(n[0]);) n[1].splice(n[1].indexOf(n[0]), 1), n[0]++;
		return r;
	}
	roll(e) {
		return {
			...ad(-1, e, this.zone(), this.classId, this.rand),
			boss: !1
		};
	}
	open(e = {}) {
		return Object.fromEntries(this.zone().monsters.map(({ type: t }) => {
			let [n, r] = this.play.used[t] ?? [0, []];
			return [t, Array.from({ length: 40 }, (e, t) => n + t).filter((n) => n >= (e[t] ?? 0) && !r.includes(n)).map((e) => this.at(t, e))];
		}));
	}
	get edge() {
		return Object.fromEntries(this.zone().monsters.map(({ type: e }) => [e, (this.play.used[e]?.[0] ?? 0) + 40]));
	}
}, tf = (e, t) => typeof t == "string" && Object.prototype.hasOwnProperty.call(e, t), nf = (e, t, n) => e[t] = (e[t] ?? 0) + n, rf = class {
	constructor(e, t, n) {
		this.state = e, this.play = t, this.o = n, this.progress = Object.fromEntries(N.map((e) => [e.id, lc()])), this.unlocked = /* @__PURE__ */ new Set(), this.previousZone = null, this.changes = {
			kills: {},
			exp: 0,
			gold: {},
			gained: {},
			spent: {}
		}, this.late = [], this.player = new os({
			x: 0,
			y: 0
		}, e.classId), this.shop = new ou(this.player, n.rand, () => n.now), function(e, t) {
			let { player: n, progress: r, unlocked: i } = e, { inventory: a, skills: o, hp: s, mp: c, autoAttack: l } = n, u = nr(n.classId).map((e) => [e, o.states[e].autoUseEnabled]);
			for (let e of Object.values(o.states)) Object.assign(e, {
				isLearned: !1,
				mastery: 0,
				uses: 0,
				hits: 0,
				drill: 0,
				art: 0
			});
			o.slots.fill(null), o.passiveSlots.fill(null), a.items = [];
			for (let e of L) a.equipped[e] = null;
			iu(n, {
				...t,
				inventory: [],
				equipped: {},
				auto: null
			});
			let d = t.inventory.map(sd), f = t.equipped;
			a.items = d;
			for (let e of L) a.equipped[e] = f[e] ? sd(f[e]) : null;
			a.nextUid = Number(t.nextUid), n.autoAttack = l;
			for (let [e, t] of u) o.states[e].autoUseEnabled = t;
			n.refreshStats(), n.hp = Math.min(s, n.maxHp), n.mp = Math.min(c, n.stats.maxMp), au(e.shop, t.shop);
			let p = J(t.progress) ? t.progress : {};
			for (let { id: e } of N) Object.assign(r[e], lc(), p[e]);
			e.previousZone = nt(t.previousZone) ? t.previousZone : null, i.clear();
			for (let e of t.unlocked) i.add(e);
		}(this, e), this.player.hp = this.player.maxHp, this.zone = e.zone;
		let r = this.sec = Math.min(180, Math.max(0, n.now - n.before) / 1e3);
		t.credit = Math.min(180, t.credit + r), t.at = n.now;
		for (let e of [...this.player.skills.slots, ...this.player.skills.passiveSlots]) if (e) for (let n of [...ir, "art"]) {
			let r = ar(e, n);
			r > 0 && (t.train[`${e}/${n}`] ??= lu * r + 2);
		}
		for (let e of Object.keys(t.train)) {
			let [n, i] = e.split("/"), a = ar(n, i);
			t.train[e] = Math.min(180 * a + 2, t.train[e] + r * a);
		}
	}
	result() {
		return ud(this.state, ld(this, this.zone));
	}
	get mark() {
		return ((e, t) => id(JSON.stringify(ld(e, t))))(this, this.zone);
	}
	apply(e) {
		return !Array.isArray(e) || !tf(af, e[0]) ? "form" : af[e[0]](this, e);
	}
	kill(e, t, n) {
		let { play: r, o: i, player: a } = this;
		if (!tf(M, e) || !Number.isSafeInteger(t) || !Number.isSafeInteger(n)) return "form";
		if (t <= r.no) return "repeat";
		let o = e, s = M[o].rank === "normal", c = rt(this.zone);
		if (s ? !c.monsters.some((e) => e.type === o) : i.strict && r.boss.active !== o) return s ? "zone" : "boss";
		let l = i.strict ? function(e, t) {
			let { stats: n, skills: r, classId: i, inventory: a } = e, { attack: o, basicSkill: s, attackTime: c } = ut(i), l = M[t], u = l.rank !== "normal", d = (e) => u ? 1 : e, { dealt: f } = et(e.level, l.level), p = (e) => Math.max(n.attack * e * .1, n.attack * e * 1.1 - l.defense * (1 - n.penetration)) * f, m = Math.max(c / 2, o.cooldown / (1 + n.attackSpeed)), h = o.kind === "slash" ? p(Math.max(...o.combo)) * (1 + d(o.splash.targets)) / m : p(1) / m, { effect: g } = s;
			h += p(s.damageRate * (1 + n.skillDamage)) * d(g.kind === "lunge" ? g.targets : 4) / s.cooldown;
			for (let e of r.slots) {
				if (!e) continue;
				let { effect: t, cooldown: r } = F[e], i = F[e].masterDamage * (an[e]?.rate.at(-1) ?? 1), a = t.kind === "shot" ? t.arrows[1] * d(t.targets[1]) : t.kind === "slash" ? t.hits[1] * d(t.targets[1]) : t.kind === "nova" ? d(t.targets[1]) : 0;
				h += p(i * (1 + n.skillDamage)) * a / r;
			}
			let _ = a.equipped.weapon && V(a.equipped.weapon.itemId).weaponEffect;
			if (_) {
				let { effect: e, cooldown: t } = ic[_];
				h += p(e.rate) * (e.kind === "explosion" ? e.maxTargets : 1) / t;
			}
			return h *= (1 + n.critChance * (n.critDamage - 1)) * (1 + n.comboChance * P.comboRate) * ed, Math.max(du, l.maxHp / h);
		}(a, o) : 0;
		if (r.credit < l) return "fast";
		let u = s && n !== -1 ? i.tickets.take(o, n) : i.tickets.roll(o);
		if (!u && i.strict) return "ticket";
		r.credit -= l, r.no = t, r.proof = Math.min(Z.max, (r.proof ?? Z.start) + (s ? Z.normal : Z.boss));
		for (let e of a.skills.slots) e && on.has(e) && ((r.proofs ??= {})[e] = Math.min(Z.max, (r.proofs[e] ?? Z.start) + (s ? Z.normal : Z.boss)));
		if (nf(this.changes.kills, o, 1), u) {
			let e = od(o, a.level, c, u);
			n === -1 && this.late.push([r.no, e]), r.ground.push([r.no, [...e]]), r.ground.length > td && r.ground.shift();
		}
		let d = this.progress[this.zone];
		return s ? (d.kills++, r.boss.kills++, r.boss.due = u?.boss ?? !1) : (d.bossKills++, M[o].rank === "boss" ? d.towardLord = 0 : d.towardLord++, this.bossLeft()), null;
	}
	bossLeft() {
		return this.play.boss = {
			...rd(),
			cooledFrom: this.o.before
		}, null;
	}
	bossCame(e) {
		let { boss: t } = this.play, n = rt(this.zone);
		if (e !== n.midBoss.type && e !== n.lord.type) return "boss";
		if (this.o.strict) {
			if (t.active || !t.due || t.kills < n.midBoss.minKills) return "boss";
			if (this.o.now - t.cooledFrom < n.midBoss.cooldownSec * 1e3) return "soon";
			if (el(n, this.progress[this.zone], this.player.level, this.player.stats) !== e) return "boss";
		}
		return this.play.boss = {
			...t,
			active: e,
			kills: 0,
			due: !1
		}, null;
	}
	travel(e) {
		return !nt(e) || e === this.zone ? "zone" : (this.previousZone = this.zone, this.zone = e, this.unlocked.add(e), this.play.boss = rd(), null);
	}
	ride(e, t) {
		let n = (
		// src/systems/ride.ts
		function(e, t, n, r) {
			if (!nt(n)) return "closed";
			if (t === n) return "same";
			let i = il(t, n);
			return i === r ? e.gold < i ? "gold" : "ok" : "changed";
		})(this.player, this.zone, e, t);
		if (n !== "ok") return n;
		let r = il(this.zone, e);
		return this.player.gold -= r, this.earn("travel", -r), this.travel(e), "ok";
	}
	pick(e, t, n = !0) {
		let r = this.play.ground.find(([t]) => t === e)?.[1], i = r && Number.isInteger(t) ? r[t] : void 0;
		return !r || !i ? "pick" : (n ? this.receive(i) : null) || (r[t] = null, r.every((e) => e === null) && (this.play.ground = this.play.ground.filter(([t]) => t !== e)), null);
	}
	earn(e, t) {
		nf(this.changes.gold, e, t);
	}
	moved(e, t) {
		nf(t > 0 ? this.changes.gained : this.changes.spent, e, Math.abs(t));
	}
	buy(e, t, n, r) {
		if (typeof e != "string" || !B.has(e) || n !== null && !Number.isInteger(n)) return "form";
		let i = this.player.gold, a = this.shop.buy({
			itemId: e,
			price: t,
			index: n,
			sold: !1
		}, r);
		return a === "ok" ? (this.earn("buy", this.player.gold - i), this.moved(e, r), null) : a;
	}
	sell(e, t, n) {
		if (!Array.isArray(e) || !e.every((e) => Array.isArray(e) && e.length === 2)) return "form";
		let r = e.map(([e, t]) => ({
			uid: e,
			count: t,
			itemId: this.player.inventory.find(e)?.itemId
		})), i = n ? this.shop.sellMany(r, t === !0)?.gold : this.shop.sell(r[0].uid, r[0].count);
		if (!i) return "sell";
		this.earn("sell", i);
		for (let { itemId: e, count: t } of r) this.moved(e, -t);
		return null;
	}
	discard(e, t) {
		let n = this.player.inventory.find(e)?.itemId;
		return function(e, t, n) {
			return !e.inventory.find(t)?.granted || !e.inventory.remove(t, n) ? "invalid" : (e.record?.([
				"discard",
				t,
				n
			]), "ok");
		}(this.player, e, t) === "ok" ? (this.moved(n, -t), null) : "item";
	}
	use(e) {
		let t = this.player.inventory.find(e), n = t && V(t.itemId).type;
		if (!t || n !== "equipment" && n !== "book") return "item";
		if (this.o.strict && !this.o.waive && oc(t) && this.player.level < V(t.itemId).level) return "level";
		let r = al(this.player, t.uid);
		return r === "ok" ? (n === "book" && this.moved(t.itemId, -1), null) : r;
	}
	drink(e) {
		let { player: t } = this, n = t.inventory.find(e), r = n && V(n.itemId);
		return !n || r?.type !== "consumable" || !r.restore ? "item" : t.level < r.level ? "level" : (t.inventory.remove(n.uid), this.moved(n.itemId, -1), null);
	}
	scroll(e) {
		let { player: t, play: n, zone: r } = this, i = t.inventory.find(e), a = i && V(i.itemId);
		return !i || a?.type !== "scroll" ? "item" : a.zone === r ? n.boss.active ? "boss" : (t.inventory.remove(i.uid), this.moved(i.itemId, -1), n.boss = {
			...n.boss,
			active: rt(r).lord.type
		}, null) : "zone";
	}
	off(e) {
		if (!L.includes(e)) return "form";
		let t = function(e, t) {
			return e.inventory.equipped[t] ? e.inventory.unequip(t) ? (e.refreshStats(), e.record?.(["off", t]), "ok") : "full" : "invalid";
		}(this.player, e);
		return t === "ok" ? null : t;
	}
	invest(e) {
		return J(e) ? function(e, t, n) {
			let r = f(t);
			if (r < 1 || r > e.pointsLeft || !u.every((e) => Number.isSafeInteger(t[e]) && t[e] >= 0)) return "invalid";
			let i = e.attributes, a = d();
			for (let e of u) a[e] = i[e] + t[e];
			return e.attributes = a, e.refreshStats(), n() ? (e.record?.(["invest", { ...t }]), "ok") : (e.attributes = i, e.refreshStats(), "storage");
		}(this.player, e, () => !0) === "ok" ? null : "points" : "form";
	}
	reset(e) {
		let t = this.player.inventory.find(e)?.itemId, n = function(e, t, n) {
			let { inventory: r } = e, i = r.find(t), a = i && V(i.itemId);
			if (!i || a?.type !== "consumable" || a.restore) return "invalid";
			if (!e.alive) return "dead";
			if (f(e.attributes) === 0) return "unspent";
			let o = e.attributes, [s, c] = [r.items, i.count], { hp: l, mp: u } = e;
			return e.attributes = d(), r.remove(t), e.refreshStats(), n() ? (e.record?.(["reset", t]), "ok") : (e.attributes = o, i.count = c, r.items = s, e.refreshStats(), e.hp = l, e.mp = u, "storage");
		}(this.player, e, () => !0);
		return n === "ok" ? (this.moved(t, -1), null) : n;
	}
	skill(e, t) {
		if (!tf(F, e) || !Number.isInteger(t)) return "form";
		let { skills: n } = this.player, r = () => [...n.slots, ...n.passiveSlots], i = r(), a = t === -1 ? function(e, t) {
			return e.skills.unequip(t) ? (e.refreshStats(), e.record?.([
				"skill",
				t,
				-1
			]), "ok") : "invalid";
		}(this.player, e) : function(e, t, n) {
			return e.skills.states[t].isLearned ? e.skills.equip(t, n) ? (e.refreshStats(), e.record?.([
				"skill",
				t,
				n
			]), "ok") : "invalid" : "unlearned";
		}(this.player, e, t);
		if (a !== "ok") return a;
		let o = r();
		for (let e of i) e && !o.includes(e) && (this.play.loose[e] = this.o.now);
		return null;
	}
	train(e, t) {
		if (!tf(F, e) || t.length !== ir.length || !t.every((e) => Number.isSafeInteger(e) && e >= 0)) return "form";
		let { player: { skills: n }, play: r, o: i } = this, a = e;
		if (!n.states[a].isLearned) return "unlearned";
		if (i.strict && !n.isEquipped(a) && !(i.now - (r.loose[a] ?? 0) < uu)) return "unequipped";
		let o = ir.map((e, n) => {
			let i = ar(a, e);
			return (r.train[`${a}/${e}`] ?? (i > 0 ? (lu + this.sec) * i + 2 : 0)) - t[n];
		});
		if (i.strict && o.some((e) => e < 0)) return "fast";
		if (I[a]) {
			let [e, s, , c] = t;
			if (c > e) return "form";
			let l = i.strict ? Math.min(c, Math.floor(r.proof ?? Z.start)) : c;
			return i.strict && (r.proof = (r.proof ?? Z.start) - l), ir.forEach((e, n) => t[n] && (r.train[`${a}/${e}`] = o[n])), n.practice(a, e, s, l), null;
		}
		return ir.forEach((e, i) => {
			t[i] && (r.train[`${a}/${e}`] = o[i], n.train(a, t[i] * ((e, t) => t === "practice" ? F[e].practice?.gain ?? 0 : F[e].training[t])(a, e)));
		}), this.player.refreshStats(), null;
	}
	art(e, t) {
		if (!tf(F, e) || !on.has(e) || !Number.isSafeInteger(t) || t < 1) return "form";
		let { player: { skills: n }, play: r, o: i } = this;
		if (!n.states[e].isLearned) return "unlearned";
		if (!i.strict) return n.useArt(e, t), null;
		if (!n.isEquipped(e) && !(i.now - (r.loose[e] ?? 0) < uu)) return "unequipped";
		let a = `${e}/art`, o = (r.train[a] ?? (lu + this.sec) * ar(e, "art") + 2) - t;
		if (o < 0) return "fast";
		r.train[a] = o;
		let s = r.proofs?.[e] ?? Z.start, c = Math.min(t, Math.floor(s));
		return (r.proofs ??= {})[e] = s - c, n.useArt(e, c), null;
	}
	receive([e, t]) {
		let { player: n, changes: r } = this;
		if (e === "exp") {
			let e = Math.round(t * this.o.rate);
			if (r.exp += e, n.gainExp(e) > 0) for (let { id: e } of st(n.level)) this.unlocked.add(e);
		} else if (e === "gold") n.gold += t, this.earn("hunt", t);
		else if (e === "item") {
			if (!n.inventory.add(t)) return "full";
			this.moved(t, 1);
		}
		return null;
	}
}, af = {
	kill: (e, [, t, n, r]) => e.kill(t, n, r),
	pick: (e, [, t, n]) => e.pick(t, n),
	lost: (e, [, t, n]) => e.pick(t, n, !1),
	boss: (e, [, t]) => e.bossCame(t),
	gone: (e) => e.bossLeft(),
	zone: (e, [, t]) => e.travel(t),
	buy: (e, [, t, n, r, i]) => e.buy(t, n, r, i),
	sell: (e, [, t, n]) => e.sell([[t, n]], !1, !1),
	sells: (e, [, t, n]) => e.sell(t, n, !0),
	discard: (e, [, t, n]) => e.discard(t, n),
	use: (e, [, t]) => e.use(t),
	off: (e, [, t]) => e.off(t),
	drink: (e, [, t]) => e.drink(t),
	sort: (e) => (function(e) {
		e.inventory.sort(), e.record?.(["sort"]);
	}(e.player), null),
	scroll: (e, [, t]) => e.scroll(t),
	invest: (e, [, t]) => e.invest(t),
	reset: (e, [, t]) => e.reset(t),
	skill: (e, [, t, n]) => e.skill(t, n),
	train: (e, [, t, ...n]) => e.train(t, n),
	art: (e, [, t, n]) => e.art(t, n)
}, of = (e, t) => e.itemId === t.itemId && !!e.bound == !!t.bound;
function sf(e, t, n, r, i) {
	let a = t.map((e) => ({ ...e })), o = [], s = (e) => ({
		result: e,
		stored: a,
		log: o
	});
	for (let [t, c, l] of n) if (t === "in") {
		let n = e.find(c);
		if (!n) return s(Object.values(e.equipped).some((e) => e?.uid === c) ? "worn" : "missing");
		if (l < 1 || l > n.count) return s("count");
		if (n.granted) return s("granted");
		let { itemId: u, enhancementLevel: d } = n, f = n.bound === !0, p = B.get(u).maxStack, m = l;
		if (p > 1) for (let e of a) {
			if (e.listed || !of(e, n) || e.count >= p || m === 0) continue;
			let t = Math.min(m, p - e.count);
			e.count += t, e.inAt = r, m -= t;
		}
		let h = p === 1 ? n.id ?? i() : null;
		for (; m > 0; m -= p) {
			if (a.length >= 100) return s("storage_full");
			a.push({
				id: h ?? i(),
				itemId: u,
				count: Math.min(m, p),
				enhancementLevel: d,
				bound: f,
				listed: !1,
				inAt: r,
				outAt: 0
			});
		}
		e.remove(n.uid, l), o.push({
			kind: t,
			itemId: u,
			count: l,
			enhancementLevel: d,
			bound: f,
			item: h
		});
	} else {
		let n = a.find((e) => e.id === c);
		if (!n) return s("missing");
		if (n.listed) return s("listed");
		if (l < 1 || l > n.count) return s("count");
		let { itemId: r, enhancementLevel: i, bound: u, id: d } = n, f = B.get(r).maxStack === 1, p = {
			itemId: r,
			count: l,
			enhancementLevel: i,
			...u ? { bound: u } : {},
			...f ? { id: d } : {}
		};
		if (!e.put(p)) return s("bag_full");
		n.count -= l, a = a.filter((e) => e.count > 0), o.push({
			kind: t,
			itemId: r,
			count: l,
			enhancementLevel: i,
			bound: u,
			item: f ? d : null
		});
	}
	return s("ok");
}
function cf(e, t) {
	let n = new Map(e.map((e) => [e.id, e])), r = new Set(t.map((e) => e.id));
	return {
		gone: e.filter((e) => !r.has(e.id)).map((e) => e.id),
		kept: t.filter((e) => {
			let t = n.get(e.id);
			return !t || t.count !== e.count || t.inAt !== e.inAt;
		})
	};
}
// src/data/pedlar.ts
var lf = 216e5, uf = (e) => Math.floor(e / lf), df = [
	[1, 150],
	[151, 450],
	[451, 1e3]
], ep = [
	{
		upTo: 300,
		chance: .5
	},
	{
		upTo: 650,
		chance: .3
	},
	{
		upTo: 1e3,
		chance: .2
	}
], tp = (e, t, n) => [...B.values()].filter((r) => r.type === "equipment" && r.grade === e && !r.unique && r.weaponEffect === null && !/^long(bow|sword)/.test(r.id) && r.level >= t && r.level <= n);
function np({ gold: e, inventory: t }, n, r, i) {
	return n ? n.price !== i || r < 1 ? "changed" : r > n.left ? "sold_out" : r + n.mine > n.each ? "limit" : e < n.price * r ? "gold" : t.canAdd(n.itemId, r) ? "ok" : "full" : "closed";
}
// src/systems/artsAdmin.ts
var rp = [
	"look",
	"begin",
	"end",
	"learn",
	"forget",
	"stage"
], ip = [
	"skills",
	"slots",
	"passiveSlots",
	"arts"
];
function ap(e, t) {
	let n = { ...e };
	for (let e of ip) delete n[e];
	return {
		...n,
		...t
	};
}
var op = ({ skills: e }, t) => e.states[t].isLearned ? e.artLevel(t) + 1 : 0;
function sp({ action: e, skill: t, stage: n }, r) {
	return rp.includes(e) ? e === "look" || e === "begin" || e === "end" ? { action: e } : typeof t != "string" || !nr(r).includes(t) || !an[t] ? null : e === "stage" ? Number.isInteger(n) && n >= 1 && n <= 10 ? {
		action: e,
		skill: t,
		stage: n
	} : null : {
		action: e,
		skill: t
	} : null;
}
function cp(e, { action: t, skill: n, stage: r }) {
	let { skills: i } = e, a = i.states[n], o = op(e, n), s = (e) => ({
		result: e,
		from: o,
		to: o
	});
	if (t === "learn") {
		if (!i.learn(n)) return s("same");
	} else if (t === "forget") {
		if (!a.isLearned) return s("same");
		i.unequip(n), Object.assign(a, {
			isLearned: !1,
			mastery: 0,
			uses: 0,
			hits: 0,
			drill: 0,
			art: 0,
			cooldownLeft: 0
		});
	} else if (t === "stage") {
		if (!a.isLearned) return s("invalid");
		let e = cn(n, r - 1);
		if (a.art === e) return s("same");
		a.art = e;
	} else return s("invalid");
	return {
		result: "ok",
		from: o,
		to: op(e, n)
	};
}
// src/systems/forge.ts
function lp({ inventory: e }, t) {
	return Object.values(e.equipped).find((e) => e?.uid === t) ?? e.find(t);
}
function up({ inventory: e }, t) {
	let n = L.find((n) => e.equipped[n] === t);
	n ? e.equipped[n] = null : e.remove(t.uid);
}
function dp(e, t, n, r) {
	let i = function(e, t, n) {
		let r = lp(e, t);
		if (!r) return "missing";
		if (n !== void 0 && n !== r.enhancementLevel) return "changed";
		if (!function(e) {
			let t = V(e);
			return t.type === "equipment" && Object.keys(t.stats).some((e) => no.has(e));
		}(r.itemId)) return "useless";
		let i = oo(r);
		return i ? e.gold < i.gold ? "gold" : e.inventory.countOf("starIron") < i.iron ? "iron" : "ok" : "max";
	}(e, t, n);
	if (i !== "ok") return {
		result: i,
		done: null
	};
	let { inventory: a } = e, o = lp(e, t), { to: s, chance: c, breaks: l, gold: u, iron: d } = oo(o);
	e.gold -= u;
	let f = d;
	for (let e of [...a.items]) {
		if (f === 0) break;
		if (e.itemId !== "starIron") continue;
		let t = Math.min(f, e.count);
		a.remove(e.uid, t), f -= t;
	}
	let p = o.enhancementLevel, m = r(), h = m < c, g = !h && l;
	return h && (o.enhancementLevel = s), g && up(e, o), e.refreshStats(), {
		result: i,
		done: {
			itemId: o.itemId,
			from: p,
			to: h ? s : p,
			success: h,
			broken: g,
			chance: c,
			roll: m,
			gold: u,
			iron: d
		}
	};
}
// supabase/functions/play/play.ts
var em = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, tm = 2e5, Q = 3, nm = (e) => Array.from({ length: 6 }, () => Math.floor(e() * 2 ** 32).toString(36)).join("");
function $(e, t, n, r, i, a = !1) {
	let o, s = new ef(t, e.classId, () => rt(o.zone), i), c = oe(n)?.rate ?? 1;
	return o = new rf(e, t, {
		now: n,
		before: r,
		rate: c,
		tickets: s,
		rand: i,
		strict: !0,
		waive: a
	}), {
		ledger: o,
		tickets: s,
		rate: c
	};
}
var rm = (e) => ({
	level: e.level,
	exp: e.exp,
	gold: e.gold
});
async function im(e, t, n) {
	let r = t ?? {};
	return typeof r.character != "string" || !em.test(r.character) ? { error: "form" } : r.op === "enter" ? am(e, r.character, r.v, n) : r.op === "report" ? sm(e, r.character, r, n) : r.op === "storage" ? cm(e, r.character, r, n) : r.op === "forge" ? dm(e, r.character, r, n) : r.op === "pedlar" ? rh(e, r.character, r, n) : r.op === "travel" ? th(e, r.character, r, n) : r.op === "grant" ? ih(e, r.character, r, n) : r.op === "arts" ? ah(e, r.character, r, n) : { error: "form" };
}
async function am(e, t, n, { rpc: r, rand: i }) {
	let a = await r("play_enter", {
		who: e,
		character_id: t
	});
	if (a.error) return { error: a.error };
	if (X(a.state.classId, n)) return { error: "update" };
	let o = a.play, s = nd(o?.seed ?? nm(i));
	o && function(e, t, n) {
		t.used = e.used, t.proof = e.proof, t.proofs = e.proofs;
		let r = Math.max(0, n - (e.at ?? n)) / 1e3;
		t.credit = Math.min(cu, e.credit + r);
		for (let [n, i] of Object.entries(e.train ?? {})) {
			let [e, a] = n.split("/"), o = ar(e, a);
			t.train[n] = I[e] ? i : Math.min(lu * o + 2, i + r * o);
		}
	}(o, s, a.now);
	let { ledger: c, tickets: l, rate: u } = $(function(e) {
		let t = new os({
			x: 0,
			y: 0
		}, e.classId);
		if (Number.isSafeInteger(e.nextUid)) return e;
		iu(t, e);
		let n = nt(e.zone) ? e.zone : N[0].id, r = J(e.progress) ? e.progress : {}, i = Object.fromEntries(N.map(({ id: e }) => [e, {
			...lc(),
			...J(r[e]) ? r[e] : {}
		}])), a = /* @__PURE__ */ new Set([...Array.isArray(e.unlocked) ? e.unlocked.filter(nt) : [], ...st(t.level).map((e) => e.id)]), o = new ou(t, () => 0);
		return au(o, e.shop), ud(e, ld({
			player: t,
			shop: o,
			progress: i,
			previousZone: nt(e.previousZone) ? e.previousZone : null,
			unlocked: a
		}, n));
	}(a.state), s, a.now, a.now, i), d = rm(a.state);
	s.ground = o?.ground ?? [];
	for (let [e, t] of [...s.ground]) t.forEach((t, n) => t && c.pick(e, n));
	s.ground = [], c.shop.refresh();
	let f = c.result(), p = await r("play_commit", {
		who: e,
		character_id: t,
		play_session: a.session,
		base_rev: a.rev,
		base_seq: 0,
		new_seq: 0,
		at_ms: a.now,
		new_state: f,
		new_play: s,
		log: {
			before: d,
			after: rm(f),
			changes: eh(c.changes, o?.rides)
		},
		rejects: null
	});
	return p === "ok" ? {
		session: a.session,
		now: a.now,
		rate: u,
		state: f,
		tickets: l.open()
	} : { error: p === "conflict" ? "busy" : p };
}
async function om(e, t, n, r, i, a) {
	let o = Array.isArray(r.inventory) ? r.inventory : [], s = Object.values(r.equipped ?? {});
	if (![...o, ...s].some((e) => e && oc(e) && Number(r.level) < V(e.itemId).level) || !i.some((e) => e.events.some((e) => Array.isArray(e) && e[0] === "use"))) return !1;
	let c = await a("grant_load", {
		who: e,
		character_id: t,
		play_session: n,
		request: crypto.randomUUID()
	});
	return !c.denied && !c.error;
}
async function sm(e, t, n, { rpc: r, rand: i }) {
	let a = function(e) {
		if (!Array.isArray(e) || e.length > 50) return null;
		let t = 0;
		for (let n of e) {
			if (!n || !Number.isSafeInteger(n.n) || n.n < 1 || !Array.isArray(n.events)) return null;
			t += n.events.length;
		}
		return t <= 4e3 ? e : null;
	}(n.batches);
	if (!a || typeof n.session != "string" || !em.test(n.session)) return await r("play_reject", {
		who: e,
		character_id: t,
		why: "form",
		detail: JSON.stringify(n).slice(0, 300)
	}), { error: "form" };
	for (let o = 0; o < Q; o++) {
		let o = await r("play_load", {
			who: e,
			character_id: t,
			play_session: n.session
		});
		if (o.error) return { error: o.error };
		let s = a.filter((e) => e.n > o.seq);
		if (s.some((e, t) => e.n !== o.seq + 1 + t)) return { error: "order" };
		let c = await om(e, t, n.session, o.state, s, r), { ledger: l, tickets: u, rate: d } = $(dd(o.state, n.settings), o.play, o.now, o.last, i, c), f = rm(o.state), p = u.edge, m = [];
		for (let { events: e } of s) for (let t of e) {
			let e = l.apply(t);
			e && m.push([e, JSON.stringify(t) ?? ""]);
		}
		let h = m.length > 0, g = n.mark === l.mark, _ = n.more === !0;
		!h && !g && !_ && s.length > 0 && m.push(["differs", `${String(n.mark)} ${l.mark}`]);
		let ee = s.length > 0 && !_ && l.shop.refresh(), te = !h && (g || _) && n.known === o.seq, v = l.result(), ne = o.seq + s.length;
		if (s.length > 0) {
			let { rides: i } = l.play;
			delete l.play.rides;
			let a = await r("play_commit", {
				who: e,
				character_id: t,
				play_session: n.session,
				base_rev: o.rev,
				base_seq: o.seq,
				new_seq: ne,
				at_ms: o.now,
				new_state: v,
				new_play: l.play,
				log: {
					before: f,
					after: rm(v),
					changes: eh(l.changes, i)
				},
				rejects: m
			});
			if (a === "conflict") continue;
			if (a !== "ok") return { error: a };
		}
		if (X(o.state.classId, n.v)) return { error: "update" };
		let re = {
			seq: ne,
			now: o.now,
			rate: d,
			late: l.late,
			...ee ? { shop: cd(l.shop) } : {}
		};
		return te ? {
			...re,
			tickets: u.open(p)
		} : {
			...re,
			full: {
				state: v,
				tickets: u.open(),
				ground: l.play.ground,
				boss: l.play.boss.active,
				no: l.play.no
			},
			refused: h
		};
	}
	return { error: "busy" };
}
async function cm(e, t, n, { rpc: r, rand: i }) {
	var a = n.moves;
	let o = !Array.isArray(a) || a.length > 100 ? null : a.every((e) => Array.isArray(e) && e.length === 3 && Number.isSafeInteger(e[2]) && (e[0] === "in" && Number.isSafeInteger(e[1]) || e[0] === "out" && typeof e[1] == "string")) ? a : null, { session: s, request: c } = n;
	if (!o || typeof s != "string" || !em.test(s) || typeof c != "string" || !em.test(c)) return await r("play_reject", {
		who: e,
		character_id: t,
		why: "form",
		detail: JSON.stringify(n).slice(0, 300)
	}), { error: "form" };
	for (let a = 0; a < Q; a++) {
		let a = await r("storage_load", {
			who: e,
			character_id: t,
			play_session: s,
			request: c
		});
		if (a.error) return { error: a.error };
		if (X(a.state.classId, n.v)) return { error: "update" };
		let { ledger: l, tickets: u, rate: d } = $(a.state, a.play, a.now, a.last, i), f = (e, t, n) => ({
			seq: a.seq,
			now: a.now,
			rate: d,
			late: [],
			refused: !1,
			result: e,
			storage: n,
			full: {
				state: t,
				tickets: u.open(),
				ground: l.play.ground,
				boss: l.play.boss.active,
				no: l.play.no
			}
		});
		if (o.length === 0) return {
			result: "ok",
			storage: a.storage
		};
		if (a.done) return f("ok", a.state, a.storage);
		let p = sf(l.player.inventory, a.storage, o, a.now, () => crypto.randomUUID());
		if (p.result !== "ok") return f(p.result, a.state, a.storage);
		let m = l.result(), h = {
			...cf(a.storage, p.stored),
			moves: p.log
		}, g = await r("storage_commit", {
			who: e,
			character_id: t,
			play_session: s,
			base_rev: a.rev,
			base_seq: a.seq,
			at_ms: a.now,
			new_state: m,
			new_play: l.play,
			storage_rev: a.storage_rev,
			request: c,
			change: h
		});
		if (g === "conflict") continue;
		if (g !== "ok") return { error: g };
		let _ = new Set(p.log.flatMap((e) => e.kind === "out" ? [e.itemId] : []));
		return f("ok", m, p.stored.map((e) => _.has(e.itemId) ? {
			...e,
			outAt: a.now
		} : e));
	}
	return { error: "busy" };
}
async function lm(e, t, n, r, { rpc: i }) {
	let { session: a, request: o } = n;
	return typeof a == "string" && em.test(a) && typeof o == "string" && em.test(o) && r.every((e) => Number.isSafeInteger(e)) ? {
		session: a,
		request: o
	} : (await i("play_reject", {
		who: e,
		character_id: t,
		why: "form",
		detail: JSON.stringify(n).slice(0, 300)
	}), null);
}
var um = (e, { ledger: t, tickets: n, rate: r }, i) => ({
	seq: e.seq,
	now: e.now,
	rate: r,
	late: [],
	refused: !1,
	full: {
		state: i,
		tickets: n.open(),
		ground: t.play.ground,
		boss: t.play.boss.active,
		no: t.play.no
	}
});
async function dm(e, t, n, r) {
	let { rpc: i, rand: a } = r, { uid: o, level: s } = n, c = await lm(e, t, n, [o, s], r);
	if (!c) return { error: "form" };
	let l = {
		who: e,
		character_id: t,
		play_session: c.session
	};
	for (let e = 0; e < Q; e++) {
		let e = await i("forge_load", {
			...l,
			request: c.request
		});
		if (e.error) return { error: e.error };
		if (X(e.state.classId, n.v)) return { error: "update" };
		let t = $(e.state, e.play, e.now, e.last, a), r = (n, r, i) => ({
			...um(e, t, r),
			result: n,
			success: i?.success ?? !1,
			broken: i?.broken ?? !1,
			level: i?.to ?? s
		});
		if (e.done) return r("ok", e.state, e.done);
		let { result: u, done: d } = dp(t.ledger.player, o, s, a);
		if (!d) return r(u, e.state, null);
		let f = t.ledger.result(), p = await i("forge_commit", {
			...l,
			base_rev: e.rev,
			base_seq: e.seq,
			at_ms: e.now,
			new_state: f,
			new_play: t.ledger.play,
			request: c.request,
			attempt: d
		});
		if (p !== "conflict") return p === "ok" ? r("ok", f, d) : { error: p };
	}
	return { error: "busy" };
}
var eh = (e, t) => t?.length ? {
	...e,
	rides: t
} : e;
async function th(e, t, n, r) {
	let { rpc: i, rand: a } = r, { to: o, price: s } = n, c = typeof o == "string" ? await lm(e, t, n, [s], r) : null;
	if (!c) return { error: "form" };
	let l = {
		who: e,
		character_id: t,
		play_session: c.session
	};
	for (let e = 0; e < Q; e++) {
		let e = await i("play_load", l);
		if (e.error) return { error: e.error };
		if (X(e.state.classId, n.v)) return { error: "update" };
		let t = e.play.ride?.request === c.request, r = $(e.state, e.play, e.now, e.last, a), { ledger: u } = r, d = (t, n) => ({
			...um(e, r, n),
			result: t
		});
		if (t) return d("ok", e.state);
		let f = u.zone, p = u.ride(o, s);
		if (p !== "ok") return d(p, e.state);
		u.play.ride = {
			request: c.request,
			to: o
		}, u.play.rides = [...u.play.rides ?? [], {
			at: e.now,
			from: f,
			to: o,
			fare: s
		}].slice(-50);
		let m = u.result(), h = await i("play_commit", {
			...l,
			base_rev: e.rev,
			base_seq: e.seq,
			new_seq: e.seq,
			at_ms: e.now,
			new_state: m,
			new_play: u.play,
			log: null,
			rejects: null
		});
		if (h !== "conflict") return h === "ok" ? d("ok", m) : { error: h };
	}
	return { error: "busy" };
}
async function nh(e, t, { rpc: n, rand: r }) {
	let i = t.goods ? t : await n("pedlar_open", {
		who: e,
		new_period: uf(t.now),
		goods: function(e) {
			let t = (t) => t[Math.floor(e() * t.length)], n = (t, n, r, i, a, o = a) => ({
				slot: t,
				itemId: n,
				total: r,
				each: i,
				price: Math.round(V(n).price * (a + e() * (o - a)) / 10) * 10
			}), r = (n) => {
				let r = e(), i = Math.max(0, ep.findIndex((e) => (r -= e.chance) < 0));
				return t(tp(n, i === 0 ? 1 : ep[i - 1].upTo + 1, ep[i].upTo)).id;
			}, i = [...B.values()].filter((e) => e.type === "book" && e.grade === "rare");
			return [
				n(1, "starIron", 40, 10, 1.2),
				n(2, ia, 3, 1, .85),
				n(3, t(i).id, 2, 1, 1.1),
				...df.map(([e, r], i) => n(4 + i, t(tp("rare", e, r)).id, 2, 1, 1.1, 1.3)),
				...e() < .5 ? [n(7, r("hero"), 1, 1, 1.3, 1.6)] : [],
				...e() < .03 ? [n(8, r("legend"), 1, 1, 1.8, 2.2)] : []
			];
		}(r)
	});
	return {
		...i,
		goods: i.goods ?? []
	};
}
async function rh(e, t, n, r) {
	let { rpc: i, rand: a } = r, { slot: o, period: s, count: c, price: l } = n;
	if (o === void 0) return {
		result: "ok",
		pedlar: await nh(e, await i("pedlar_view", { who: e }), r)
	};
	let u = await lm(e, t, n, [
		o,
		s,
		c,
		l
	], r);
	if (!u) return { error: "form" };
	let d = {
		who: e,
		character_id: t,
		play_session: u.session
	};
	for (let t = 0; t < Q; t++) {
		let t = await i("pedlar_load", {
			...d,
			request: u.request
		});
		if (t.error) return { error: t.error };
		if (X(t.state.classId, n.v)) return { error: "update" };
		let f = $(t.state, t.play, t.now, t.last, a), p = await nh(e, t.pedlar, r), m = (e, n, r) => ({
			...um(t, f, n),
			result: e,
			pedlar: r
		});
		if (t.done) return m("ok", t.state, p);
		let { player: h } = f.ledger, g = p.goods.find((e) => e.slot === o), _ = c, ee = np(h, p.period === s ? g : void 0, _, l);
		if (ee !== "ok") return m(ee, t.state, p);
		h.gold -= g.price * _, h.inventory.put({
			itemId: g.itemId,
			count: _,
			enhancementLevel: 0
		});
		let te = f.ledger.result(), v = await i("pedlar_commit", {
			...d,
			base_rev: t.rev,
			base_seq: t.seq,
			at_ms: t.now,
			new_state: te,
			new_play: f.ledger.play,
			request: u.request,
			buy_period: s,
			buy_slot: o,
			buy_count: _
		});
		if (v === "conflict") continue;
		let ne = await i("pedlar_open", {
			who: e,
			new_period: -1,
			goods: []
		}), re = {
			...ne,
			goods: ne.goods ?? []
		};
		return v === "closed" || v === "sold_out" || v === "limit" ? m(v, t.state, re) : v === "ok" ? m("ok", te, re) : { error: v };
	}
	return { error: "busy" };
}
async function ih(e, t, n, r) {
	let { rpc: i, rand: a } = r, { item: o, count: s } = n, c = typeof o == "string" ? await lm(e, t, n, [s], r) : null;
	if (!c) return { error: "form" };
	let l = {
		who: e,
		character_id: t,
		play_session: c.session
	};
	for (let r = 0; r < Q; r++) {
		let r = await i("grant_load", {
			...l,
			request: c.request
		});
		if (r.denied) return await i("play_reject", {
			who: e,
			character_id: t,
			why: "denied",
			detail: JSON.stringify({
				op: "grant",
				item: o,
				count: s
			}).slice(0, 300)
		}), { result: "denied" };
		if (r.error) return { error: r.error };
		if (X(r.state.classId, n.v)) return { error: "update" };
		let u = $(r.state, r.play, r.now, r.last, a), d = (e, t) => ({
			...um(r, u, t),
			result: e
		});
		if (r.done) return d("ok", r.state);
		let f = sc(u.ledger.player.inventory, o, s);
		if (f !== "ok") return d(f, r.state);
		let p = u.ledger.result(), m = await i("grant_commit", {
			...l,
			base_rev: r.rev,
			base_seq: r.seq,
			at_ms: r.now,
			new_state: p,
			new_play: u.ledger.play,
			request: c.request,
			item: o,
			amount: s
		});
		if (m !== "conflict") return m === "denied" ? { result: "denied" } : m === "ok" ? d("ok", p) : { error: m };
	}
	return { error: "busy" };
}
async function ah(e, t, n, r) {
	let { rpc: i, rand: a } = r, o = await lm(e, t, n, [], r);
	if (!o) return { error: "form" };
	let s = {
		who: e,
		character_id: t,
		play_session: o.session
	};
	for (let r = 0; r < Q; r++) {
		let r = await i("arts_load", {
			...s,
			request: o.request
		});
		if (r.denied) {
			let { action: r, skill: a, stage: o } = n;
			return await i("play_reject", {
				who: e,
				character_id: t,
				why: "denied",
				detail: JSON.stringify({
					op: "arts",
					action: r,
					skill: a,
					stage: o
				}).slice(0, 300)
			}), {
				result: "denied",
				testing: null,
				log: []
			};
		}
		if (r.error) return { error: r.error };
		if (X(r.state.classId, n.v)) return { error: "update" };
		let c = (e) => ({
			result: e,
			testing: r.test?.at ?? null,
			log: r.log
		}), l = sp(n, r.state.classId);
		if (!l) return c("invalid");
		if (l.action === "look") return c("ok");
		let u = $(r.state, r.play, r.now, r.last, a);
		if (r.done) return {
			...um(r, u, r.state),
			...c("ok")
		};
		if (l.action === "begin" ? r.test : !r.test) return c(l.action === "begin" ? "same" : "idle");
		let { result: d, from: f, to: p } = l.action === "begin" || l.action === "end" ? {
			result: "ok",
			from: 0,
			to: 0
		} : cp(u.ledger.player, l);
		if (d !== "ok") return c(d);
		let m = l.action === "end" ? ap(r.state, r.test.kept) : u.ledger.result(), h = await i("arts_commit", {
			...s,
			base_rev: r.rev,
			base_seq: r.seq,
			at_ms: r.now,
			new_state: m,
			new_play: u.ledger.play,
			request: o.request,
			act: l.action,
			art: l.skill ?? null,
			from_stage: f,
			to_stage: p
		});
		if (h === "conflict") continue;
		if (h === "denied") return {
			result: "denied",
			testing: null,
			log: []
		};
		if (h !== "ok") return { error: h };
		let g = [{
			at: r.now,
			action: l.action,
			skill: l.skill ?? null,
			from: f,
			to: p
		}, ...r.log].slice(0, 30);
		return {
			...um(r, u, m),
			result: d,
			testing: l.action === "begin" ? r.now : l.action === "end" ? null : r.test.at,
			log: g
		};
	}
	return { error: "busy" };
}
export { tm as MAX_BODY, im as play };
