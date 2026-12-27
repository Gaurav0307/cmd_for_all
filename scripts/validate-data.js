'use strict';

const dataset = require('../data');

const seenIds = new Set();
const allIds = new Set(dataset.commands.map((c) => c.id));
const validLevels = new Set(['beginner', 'intermediate', 'advanced']);
let errors = 0;

for (const cmd of dataset.commands) {
  if (!cmd.id || seenIds.has(cmd.id)) {
    console.error(`Duplicate or missing id: ${cmd.id}`);
    errors++;
  }
  seenIds.add(cmd.id);

  if (!validLevels.has(cmd.level)) {
    console.error(`Invalid level on ${cmd.id}: ${cmd.level}`);
    errors++;
  }

  for (const field of ['name', 'category', 'summary', 'description', 'syntax', 'windowsVersions']) {
    if (!cmd[field] || typeof cmd[field] !== 'string') {
      console.error(`Missing field "${field}" on ${cmd.id}`);
      errors++;
    }
  }

  if (!Array.isArray(cmd.examples) || cmd.examples.length === 0) {
    console.error(`Command ${cmd.id} must have at least one example`);
    errors++;
  }

  if (Array.isArray(cmd.related)) {
    for (const rel of cmd.related) {
      if (!allIds.has(rel)) {
        console.error(`Broken related link on ${cmd.id} -> ${rel}`);
        errors++;
      }
    }
  }
}

for (const ch of dataset.challenges) {
  try {
    new RegExp(ch.pattern, 'i');
  } catch (err) {
    console.error(`Invalid regex pattern on challenge ${ch.id}: ${err.message}`);
    errors++;
  }
}

for (const pb of dataset.playbooks) {
  if (!pb.title || !Array.isArray(pb.steps) || pb.steps.length === 0) {
    console.error(`Invalid playbook: ${pb.id}`);
    errors++;
  }
  for (const st of pb.steps) {
    if (st.cmdId && !allIds.has(st.cmdId)) {
      console.error(`Broken playbook command link on ${pb.id} -> ${st.cmdId}`);
      errors++;
    }
  }
}

const missingBash = dataset.commands.filter((c) => !c.bash);
if (missingBash.length) {
  console.error(`Commands missing Bash equivalent: ${missingBash.map((c) => c.id).join(', ')}`);
  errors++;
}

// Confirm JSON serialization preserves challenge patterns cleanly
const parsed = JSON.parse(JSON.stringify(dataset.challenges));
if (parsed.some((c) => typeof c.pattern !== 'string' || !c.pattern.length)) {
  console.error('Challenge patterns did not serialize to non-empty strings.');
  errors++;
}

if (errors > 0) {
  console.error(`Validation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log('Dataset valid:', JSON.stringify(dataset.meta.counts));
console.log(`Categories: ${dataset.categories.length}, Playbooks: ${dataset.playbooks.length}, Guides: ${dataset.guides.length}, Operators: ${dataset.operators.length}, Quiz: ${dataset.quiz.length}, Challenges: ${dataset.challenges.length}`);
