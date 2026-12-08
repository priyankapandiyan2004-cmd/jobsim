Interview({
  key: 'technical', round: 3, displayRound: 2, nav: 'technical', title: 'Technical Interview',
  intro: 'Practise technical interview questions, explain core concepts and review answer feedback as you go.',
  facts: p => [['messages-square', 'Questions', 'Technical'], ['spell-check', 'Evaluation', 'Answer-based feedback'], ['target', 'Pass mark', p + '%']],
  rules: ['This round contains technical interview questions only.', 'Answer one question at a time using your microphone or the text box. Choose Evaluate & next to receive answer feedback and continue.', 'Scoring uses an answer-based rubric, or the configured AI service when available. The result states which method was used.', 'Blank answers score zero. End the interview to save your result and feedback.'],
  placeholder: 'Explain the concept, then give a short example...',
  tip: 'Tip: define the term first, then compare it with a related concept and add a one-line example.'
});
