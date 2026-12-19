import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAQ_ITEMS } from '../client/src/data/faq.js';

const translations = JSON.parse(readFileSync(new URL('../client/src/translations.json', import.meta.url), 'utf8'));
const guidePage = readFileSync(new URL('../client/src/pages/Guide.jsx', import.meta.url), 'utf8');
const appPage = readFileSync(new URL('../client/src/App.jsx', import.meta.url), 'utf8');
const faqPage = readFileSync(new URL('../client/src/pages/FAQPage.jsx', import.meta.url), 'utf8');
const homePage = readFileSync(new URL('../client/src/pages/Home.jsx', import.meta.url), 'utf8');
const faqComponent = readFileSync(new URL('../client/src/components/FAQ.jsx', import.meta.url), 'utf8');
const answers = Object.fromEntries(FAQ_ITEMS);

test('customer FAQs cover products, packages, directions, prices and ordering', () => {
  for (const question of [
    'Are your products made with natural ingredients?',
    'Are your products homemade?',
    'Are your products suitable for all hair types?',
    'How do I use Anti-Dandruff & Hair Growth Oil?',
    'Can children use Abigail Kids Hair Oil?',
    'How do I prepare the Herbal Powder Hair Mask?',
    'How do I prepare and use Hair Cleanser + Treatment?',
    'Can I apply Moisturizer Cream to wet or dry hair?',
    'What is included in the Abigail Hair Food packages?',
    'Where can I find current prices?',
    'How do I place an order?',
    'How do I pay for an order?',
    'How can I track my order?',
    'Do you offer delivery?'
  ]) assert.ok(question in answers, `FAQ question missing: ${question}`);

  assert.match(answers['How do I prepare and use Hair Cleanser + Treatment?'], /2–3 tablespoons.*300 ml.*45–60 minutes/s);
  assert.match(answers['What is included in the Abigail Hair Food packages?'], /Anti-Dandruff Oil.*Build-Up is Cleanser only/s);
  assert.match(answers['Where can I find current prices?'], /currency unconfirmed.*1200 br.*1500 br/s);
  assert.match(answers['What size is Moisturizer Cream?'], /Moisturizer Cream is 200 ml/);
  assert.doesNotMatch(answers['What size is Moisturizer Cream?'], /200 g|not confirmed|conflict/);
});

test('every customer-facing FAQ question and answer has an Amharic translation', () => {
  for (const [question, answer] of FAQ_ITEMS) {
    assert.ok(translations[question], `Missing Amharic FAQ question: ${question}`);
    assert.ok(translations[answer], `Missing Amharic FAQ answer: ${answer}`);
  }
  for (const label of ['See all FAQs', 'Clear filters', 'Show more', 'Shop now', 'Size not confirmed', 'Package image coming soon', 'Package image not yet provided', 'Added to bag', 'Package added to bag', 'Abigail Hair Food hair-care collection', 'TikTok video coming soon', 'Watch on TikTok']) assert.ok(translations[label], `Missing Amharic UI string: ${label}`);
});

test('How to Use cards open full product-specific details', () => {
  assert.match(guidePage, /function getProductSteps\(item\)/);
  assert.match(guidePage, /className="detail-steps"/);
  assert.ok(guidePage.includes('<T>Application steps</T>'));
  assert.match(guidePage, /steps\.map/);
  assert.match(guidePage, /guide-card-actions/);
  assert.match(guidePage, /TikTokAction/);
});

test('FAQ routes redirect to the combined guide page', () => {
  assert.match(appPage, /path="\/faq"/);
  assert.match(appPage, /path="\/faq.html"/);
  assert.match(faqPage, /pathname: '\/guide'/);
  assert.match(faqPage, /guide-faq-title/);
});

test('home shows six FAQs with the first expanded and keeps the full list on guide page', () => {
  assert.match(homePage, /FAQ_ITEMS\.slice\(0,\s*6\)/);
  assert.match(homePage, /defaultOpenFirst/);
  assert.match(faqComponent, /defaultOpenFirst && index === 0/);
  assert.match(guidePage, /<FAQ items=\{FAQ_ITEMS\} id="guide-faq-title"/);
  assert.ok(guidePage.indexOf('<section id="guide-overview"') < guidePage.indexOf('<FAQ items={FAQ_ITEMS}'));
});
