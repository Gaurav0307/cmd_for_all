'use strict';

const beginner = require('./beginner');
const beginnerMore = require('./beginner-more');
const intermediate = require('./intermediate');
const intermediateMore = require('./intermediate-more');
const advanced = require('./advanced');
const advancedMore = require('./advanced-more');
const extraBasic = require('./extra-examples-basic');
const extraAdvanced = require('./extra-examples-advanced');
const { BASH_MAP, INTENT_KEYWORDS } = require('./bash-map');
const playbooks = require('./playbooks');
const { guides, operators, quiz, challenges } = require('./guides');

const extraExamples = { ...extraBasic, ...extraAdvanced };
const levelRank = { beginner: 0, intermediate: 1, advanced: 2 };

const allBeginner = [...beginner, ...beginnerMore];
const allIntermediate = [...intermediate, ...intermediateMore];
const allAdvanced = [...advanced, ...advancedMore];

const commands = [...allBeginner, ...allIntermediate, ...allAdvanced]
  .map((cmd) => {
    const extras = extraExamples[cmd.id];
    const bash = BASH_MAP[cmd.id] || '';
    const intents = INTENT_KEYWORDS[cmd.id] || [];
    return {
      ...cmd,
      bash,
      intents,
      examples: extras && extras.length ? [...cmd.examples, ...extras] : cmd.examples,
    };
  })
  .sort((a, b) => levelRank[a.level] - levelRank[b.level] || a.order - b.order)
  .map((cmd, idx) => ({ ...cmd, order: idx + 1 }));

const categoryMap = new Map();
for (const cmd of commands) {
  const prev = categoryMap.get(cmd.category) || {
    name: cmd.category,
    count: 0,
    beginner: 0,
    intermediate: 0,
    advanced: 0,
  };
  prev.count += 1;
  prev[cmd.level] += 1;
  categoryMap.set(cmd.category, prev);
}

const categories = Array.from(categoryMap.values()).sort((a, b) => a.name.localeCompare(b.name));

const totalExamples = commands.reduce((sum, c) => sum + (c.examples ? c.examples.length : 0), 0);

const counts = {
  total: commands.length,
  beginner: allBeginner.length,
  intermediate: allIntermediate.length,
  advanced: allAdvanced.length,
  adminOnly: commands.filter((c) => c.adminRequired).length,
  examples: totalExamples,
};

module.exports = {
  meta: {
    name: 'CMD For All',
    version: '2.0.0',
    counts,
  },
  commands,
  categories,
  guides,
  operators,
  quiz,
  challenges,
  playbooks,
};
