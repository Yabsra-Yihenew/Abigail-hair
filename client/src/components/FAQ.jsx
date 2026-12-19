import { useState } from 'react';
import { useLanguage, T } from '../context/LanguageContext';
import { openDraft } from '../lib/utils';

export function Question({ id, label = 'Have another question?', button = 'Send question on Telegram', status = 'Thank you. Your question will be ready in a direct Telegram draft to @Abigailhairfoods. Tap Send there to deliver it.' }) {
  const { t } = useLanguage(); const [message, setMessage] = useState(status); const [draft, setDraft] = useState('');
  return <form className="quick-question" onSubmit={event => { event.preventDefault(); const value = new FormData(event.currentTarget).get('question').trim(); if (!value) return; const url = openDraft(`Hello Abigail Hair Food, I have a question.\n\nQuestion: ${value}`); setDraft(url); setMessage(status); }}><label htmlFor={id}><T>{label}</T></label><textarea id={id} name="question" rows="3" maxLength="800" required placeholder={t('Type your question here')}/><button className="button button-dark" type="submit"><T>{button}</T> ↗</button><p className="question-status" role="status"><T>{message}</T>{draft && <> <a href={draft} target="_blank" rel="noopener noreferrer"><T>Open direct chat with @Abigailhairfoods</T></a></>}</p></form>;
}

export function FAQ({ items, id, title, children, defaultOpenFirst = false }) {
  return <section className={`faq-section${id === 'guide-faq-title' ? ' guide-faq' : ''} section-wrap`} aria-labelledby={id}><div className="faq-heading"><p className="eyebrow"><T>HELPFUL ANSWERS</T></p><h2 id={id}><T>{title}</T></h2></div><div className="faq-list">{items.map(([question, answer], index) => <details className="faq-item" key={question} open={defaultOpenFirst && index === 0 ? true : undefined}><summary><T>{question}</T></summary><p><T>{answer}</T></p></details>)}</div>{children}</section>;
}
