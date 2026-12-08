VirtualInterview({
  key: 'hr', round: 4, nav: 'hr', title: 'Maya HR Interview',
  intro: 'Join Maya for a voice or text HR interview. Use your camera and microphone for a live video call, or choose text mode to answer without media permissions.',
  facts: p => [['users', 'Questions', 'Role-based + HR'], ['spell-check', 'Evaluation', 'Answer-based feedback'], ['target', 'Pass mark', p + '%']],
  roleOptions: ['Python Developer', 'Java Developer', 'Frontend Developer', 'Full Stack Developer', 'UI/UX Designer', 'Data Analyst', 'Software Developer'],
  rules: ['The first five questions focus on your selected job role, followed by company HR questions.', 'Camera preview stays in your browser. Recognized answer text is sent to JobSim for evaluation. Recorded audio is sent to a configured transcription provider only if browser recognition loses its network connection.', 'Answer by voice or type into the interview. Maya gives answer-specific feedback, a score out of 10 and a relevant follow-up when useful.', 'If the optional AI service is unavailable, Maya clearly labels and uses the transparent rubric rather than presenting a response as AI-generated.']
});
