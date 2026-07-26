import assert from "node:assert/strict";
import test from "node:test";

globalThis.FormApplication = class FormApplication {};
globalThis.Item = class Item {};
globalThis.game = {
  system: { id: "cyberpunk-red-core" },
  settings: { get: () => false },
  modules: new Map(),
  i18n: { localize: (key) => key },
};
globalThis.foundry = { utils: {} };

const codeRoot = process.env.CPR_TEST_ROOT || "../src";
const CPRRolls = await import(`${codeRoot}/modules/rolls/cpr-rolls.js`);
const { default: CPRMod } = await import(
  `${codeRoot}/modules/rolls/cpr-modifiers.js`
);
const { default: CPRCyberdeckItem } = await import(
  `${codeRoot}/modules/item/types/cpr-cyberdeck.js`
);
const { default: CPRProgramItem } = await import(
  `${codeRoot}/modules/item/types/cpr-program.js`
);
const { default: CPR } = await import(`${codeRoot}/modules/system/config.js`);

function effect(id, key, value, isSituational = false) {
  return {
    id,
    name: id,
    disabled: false,
    system: { isSuppressed: false },
    changes: [{ key, value: String(value), mode: 2 }],
    flags: {
      "cyberpunk-red-core": {
        changes: {
          cats: [null],
          situational: [{ isSituational, onByDefault: false }],
        },
      },
    },
  };
}

function actorWith(program) {
  return {
    getOwnedItem: () => program,
    allApplicableEffects: () => [
      effect("program-defense", "bonuses.defense", 2),
      effect("interface-effect", "bonuses.interface", 3),
      effect("all-actions", "bonuses.allActions", 1),
      effect("speed-action", "bonuses.speed", 4),
      effect("pathfinder-action", "bonuses.pathfinder", 5),
      effect("zap-action", "bonuses.zap", 6),
    ],
    getWoundStateMods: () => -2,
  };
}

const role = {
  system: {
    mainRoleAbility: "Interface",
    rank: "6",
  },
};

test("program disabled state is derived from current REZ", () => {
  const program = Object.create(CPRProgramItem.prototype);
  program.system = { rez: { value: 0 } };

  assert.equal(program.isDisabled, true);
  assert.equal(
    Object.prototype.hasOwnProperty.call(program.system, "isDisabled"),
    false
  );

  program.system.rez.value = 1;
  assert.equal(program.isDisabled, false);
});

test("quickhack is available as a program class", () => {
  assert.equal(
    CPR.programClassList.quickhack,
    "CPR.global.programClass.quickhack"
  );
});

test("program defense adds DEF and applicable modifiers, but not Interface", () => {
  const program = {
    name: "Defender",
    system: {
      atk: 5,
      def: 4,
      damage: { standard: "1d6" },
    },
  };
  const cyberdeck = Object.create(CPRCyberdeckItem.prototype);
  const roll = cyberdeck._createCyberdeckRoll(actorWith(program), {
    programId: "program-id",
    executionType: "def",
    netRoleItem: role,
  });

  assert.ok(roll instanceof CPRRolls.CPRProgramDefenseRoll);
  assert.ok(roll instanceof CPRRolls.CPRInterfaceRoll);
  assert.equal(roll.rollOrigin, CPRRolls.interfaceRollOrigins.PROGRAM_ITEM);
  assert.equal(roll.includeInterface, false);
  assert.equal(roll.roleValue, 6);

  roll.initialRoll = 7;
  roll.luck = 2;

  // 1d10 (7) + DEF (4) + mods (2 + 1 - 2) + LUCK (2).
  // The bonuses.interface effect is intentionally inapplicable here.
  assert.equal(roll.totalMods(), 1);
  assert.equal(roll._computeBase(), 14);
});

test("cyberdeck Defense adds Interface and defense modifiers", () => {
  const cyberdeck = Object.create(CPRCyberdeckItem.prototype);
  const roll = cyberdeck._createInterfaceRoll(actorWith(null), {
    interfaceAbility: "defense",
    netRoleItem: role,
  });

  assert.ok(roll instanceof CPRRolls.CPRInterfaceRoll);
  assert.equal(roll.rollOrigin, CPRRolls.interfaceRollOrigins.CYBERDECK_ACTION);
  assert.equal(roll.includeInterface, true);
  assert.equal(roll.roleValue, 6);
  assert.equal(roll.ability, "defense");

  roll.initialRoll = 7;
  roll.luck = 2;

  // 1d10 (7) + Interface (6) + mods (DEF 2 + Interface 3 + all 1 - wound 2)
  // + LUCK (2).
  assert.equal(roll.totalMods(), 4);
  assert.equal(roll._computeBase(), 19);
});

test("other cyberdeck actions continue to add Interface", () => {
  const cyberdeck = Object.create(CPRCyberdeckItem.prototype);
  const cases = [
    { ability: "speed", expectedMods: 6, expectedTotal: 21 },
    { ability: "pathfinder", expectedMods: 7, expectedTotal: 22 },
    { ability: "zap", expectedMods: 8, expectedTotal: 23 },
  ];

  cases.forEach(({ ability, expectedMods, expectedTotal }) => {
    const roll = cyberdeck._createInterfaceRoll(actorWith(null), {
      interfaceAbility: ability,
      netRoleItem: role,
    });

    assert.ok(roll instanceof CPRRolls.CPRInterfaceRoll);
    assert.equal(
      roll.rollOrigin,
      CPRRolls.interfaceRollOrigins.CYBERDECK_ACTION
    );
    assert.equal(roll.includeInterface, true);
    assert.equal(roll.roleValue, 6);
    assert.equal(roll.ability, ability);

    roll.initialRoll = 7;
    roll.luck = 2;

    assert.equal(roll.totalMods(), expectedMods);
    assert.equal(roll._computeBase(), expectedTotal);
  });
});

test("program attacks continue to add Interface", () => {
  const program = {
    name: "Sword",
    system: {
      atk: 5,
      def: 4,
      damage: { standard: "1d6" },
    },
  };
  const cyberdeck = Object.create(CPRCyberdeckItem.prototype);
  const roll = cyberdeck._createCyberdeckRoll(actorWith(program), {
    programId: "program-id",
    executionType: "atk",
    netRoleItem: role,
  });

  assert.ok(roll instanceof CPRRolls.CPRInterfaceRoll);
  assert.equal(roll.rollOrigin, CPRRolls.interfaceRollOrigins.PROGRAM_ITEM);
  assert.equal(roll.includeInterface, true);

  roll.initialRoll = 7;
  roll.luck = 2;

  // 1d10 (7) + Interface (6) + ATK (5) + mods (3 + 1 - 2) + LUCK (2).
  assert.equal(roll.totalMods(), 2);
  assert.equal(roll._computeBase(), 22);
});

test("program defense retains applicable situational modifiers", () => {
  const roll = new CPRRolls.CPRProgramDefenseRoll("Interface", 6, "DEF", 4);
  roll.ability = "defense";

  const mods = CPRMod.getSituationalRollMods(
    roll,
    [
      effect("program-defense", "bonuses.defense", 2, true),
      effect("interface-effect", "bonuses.interface", 3, true),
      effect("all-actions", "bonuses.allActions", 1, true),
    ],
    null,
    { itemTypes: { role: [] } }
  );

  assert.deepEqual(mods.map((mod) => mod.key).sort(), [
    "bonuses.allActions",
    "bonuses.defense",
  ]);
});
