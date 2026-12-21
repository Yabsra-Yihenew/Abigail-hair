import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminSearchText, filterAdminRecords } from '../client/src/lib/adminFilters.js';

const records = [
  { id: 1, name: 'Treatment Oil', category: 'Oils', stock: 4 },
  { id: 2, name: 'Hair Mask', category: 'Treatments', stock: 0 },
  { id: 3, name: 'Cream', category: 'Moisturizer', stock: 8 }
];

test('admin record search is case-insensitive and checks all supplied fields', () => {
  const result = filterAdminRecords(records, {
    query: '  TREATMENT OIL ',
    search: item => [item.name, item.category]
  });
  assert.deepEqual(result.map(item => item.id), [1]);
  assert.equal(adminSearchText(['Hair', ['Mask', null, 0]]), 'hair mask 0');
});

test('admin record filters combine search and status predicates without mutating input', () => {
  const original = structuredClone(records);
  const result = filterAdminRecords(records, {
    query: 'hair',
    search: item => item.name,
    predicate: item => item.stock === 0
  });
  assert.deepEqual(result.map(item => item.id), [2]);
  assert.deepEqual(records, original);
});

test('empty queries preserve records when no status predicate is supplied', () => {
  assert.deepEqual(filterAdminRecords(records), records);
});
