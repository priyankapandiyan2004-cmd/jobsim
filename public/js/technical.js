Interview({
  key: 'technical', round: 3, nav: 'technical', title: 'Technical Interview',
  intro: 'Explain core concepts in your own words, the way you would in a campus interview.',
  facts: p => [['messages-square', 'Questions', '15+ questions'], ['spell-check', 'Evaluation', 'Transparent rubric'], ['target', 'Pass mark', p + '%']],
  rules: ['Questions cover HTML, CSS, JavaScript, Java, SQL, DBMS, OOP, data structures, computer science basics and your project.', 'Write 3-6 sentences per answer and mention the key terms an interviewer would expect.', 'Scoring: 70% concept coverage (key terms) and 30% completeness (answer length). If an AI service is configured on the server it is used instead, and the result page says which method was used.', 'Blank answers score zero. You cannot edit answers after submitting.'],
  placeholder: 'Explain the concept, then give a short example...',
  tip: 'Tip: define the term first, then compare it with a related concept and add a one-line example.'
});
