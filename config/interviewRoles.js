const ROLE_INTERVIEWS = {
  'Python Developer': {
    focus: 'Python, data structures, APIs, testing and performance',
    scenarios: [
      {
        category: 'Python',
        question: 'How would you build a Python service that processes a large CSV without exhausting memory? Explain how you would handle invalid rows and test it.',
        keywords: ['python', 'stream', 'generator', 'memory', 'exception', 'validation', 'test']
      },
      {
        category: 'Problem Solving',
        question: 'A Python endpoint has become slow as its dataset grows. How would you measure the bottleneck and improve its time and space complexity?',
        keywords: ['python', 'profile', 'complexity', 'algorithm', 'index', 'memory', 'benchmark']
      },
      {
        category: 'Python',
        question: 'How would you structure and test a Python module that calls an unreliable external API?',
        keywords: ['python', 'function', 'exception', 'timeout', 'retry', 'mock', 'test']
      },
      {
        category: 'Data Structures',
        question: 'Which Python data structures would you choose to count repeated values in a stream, and what are their time and space tradeoffs?',
        keywords: ['python', 'dictionary', 'set', 'hash', 'complexity', 'memory', 'count']
      },
      {
        category: 'SQL and DBMS',
        question: 'A Python application needs to save records reliably. How would you model the data and handle a failure during a database transaction?',
        keywords: ['python', 'database', 'transaction', 'atomicity', 'rollback', 'validation', 'test']
      }
    ]
  },
  'Java Developer': {
    focus: 'Java, object-oriented design, collections, exceptions and testing',
    scenarios: [
      {
        category: 'Java',
        question: 'How would you design a Java service that imports records from a large file while keeping memory use predictable?',
        keywords: ['java', 'stream', 'collection', 'memory', 'exception', 'validation', 'test']
      },
      {
        category: 'OOP Concepts',
        question: 'How would you model a feature with several interchangeable payment methods in Java? Explain the abstractions and tradeoffs.',
        keywords: ['java', 'interface', 'class', 'polymorphism', 'encapsulation', 'dependency', 'test']
      },
      {
        category: 'Java',
        question: 'A Java endpoint slows down under load. How would you investigate the bottleneck and make a measured improvement?',
        keywords: ['java', 'profile', 'complexity', 'collection', 'thread', 'benchmark', 'memory']
      },
      {
        category: 'Data Structures',
        question: 'Which Java collection would you use for fast lookups while preserving insertion order, and what are its tradeoffs?',
        keywords: ['java', 'map', 'hash', 'linkedhashmap', 'complexity', 'order', 'memory']
      },
      {
        category: 'SQL and DBMS',
        question: 'How should a Java application handle a database transaction when one step in a multi-step update fails?',
        keywords: ['java', 'database', 'transaction', 'commit', 'rollback', 'exception', 'atomicity']
      }
    ]
  },
  'Frontend Developer': {
    focus: 'HTML, CSS, JavaScript, accessibility, responsive design and testing',
    scenarios: [
      {
        category: 'HTML and CSS',
        question: 'How would you build an accessible, responsive form that works well on mobile and desktop?',
        keywords: ['html', 'semantic', 'label', 'keyboard', 'accessibility', 'css', 'responsive']
      },
      {
        category: 'JavaScript',
        question: 'A page needs to load and display data from an API. How would you handle loading, errors, and updates without making the interface confusing?',
        keywords: ['javascript', 'promise', 'async', 'error', 'loading', 'dom', 'state']
      },
      {
        category: 'Problem Solving',
        question: 'A page renders slowly on a lower-end phone. How would you identify the cause and improve its performance?',
        keywords: ['javascript', 'profile', 'render', 'network', 'image', 'bundle', 'measure']
      },
      {
        category: 'HTML and CSS',
        question: 'When would you choose CSS Grid over Flexbox, and how would you make the layout adapt to different screen sizes?',
        keywords: ['css', 'grid', 'flexbox', 'layout', 'responsive', 'media query', 'alignment']
      },
      {
        category: 'JavaScript',
        question: 'How would you test an interactive component and ensure keyboard and screen-reader users can operate it?',
        keywords: ['javascript', 'test', 'keyboard', 'accessibility', 'aria', 'focus', 'interaction']
      }
    ]
  },
  'Full Stack Developer': {
    focus: 'frontend, APIs, backend validation, databases and end-to-end testing',
    scenarios: [
      {
        category: 'Full Stack',
        question: 'Walk through how you would implement a user-facing feature from its form to a persisted database record.',
        keywords: ['frontend', 'api', 'backend', 'validation', 'database', 'error', 'test']
      },
      {
        category: 'JavaScript',
        question: 'How should a web application handle a slow or failed API request while keeping its interface responsive?',
        keywords: ['javascript', 'async', 'loading', 'error', 'timeout', 'retry', 'state']
      },
      {
        category: 'SQL and DBMS',
        question: 'How would you design a relational schema for a feature with users and multiple saved records per user?',
        keywords: ['database', 'sql', 'foreign key', 'index', 'relationship', 'constraint', 'query']
      },
      {
        category: 'Problem Solving',
        question: 'A feature works locally but fails in production. How would you diagnose the issue across browser, API and database layers?',
        keywords: ['logs', 'reproduce', 'browser', 'api', 'database', 'environment', 'test']
      },
      {
        category: 'Full Stack',
        question: 'How would you protect a full-stack application endpoint that stores user-provided data?',
        keywords: ['authentication', 'authorization', 'validation', 'sanitize', 'limit', 'database', 'security']
      }
    ]
  },
  'UI/UX Designer': {
    focus: 'user research, interaction design, accessibility, prototyping and usability testing',
    scenarios: [
      {
        category: 'User Research',
        question: 'How would you learn why users abandon a multi-step onboarding flow before redesigning it?',
        keywords: ['research', 'interview', 'analytics', 'observation', 'hypothesis', 'user', 'evidence']
      },
      {
        category: 'Interaction Design',
        question: 'How would you design an onboarding flow that helps a first-time user recover from an input error?',
        keywords: ['wireframe', 'feedback', 'error', 'affordance', 'accessibility', 'prototype', 'user']
      },
      {
        category: 'Accessibility',
        question: 'How would you check that a new interface can be used by people navigating with a keyboard or screen reader?',
        keywords: ['accessibility', 'keyboard', 'contrast', 'screen reader', 'semantic', 'focus', 'test']
      },
      {
        category: 'Usability Testing',
        question: 'How would you run a usability test for a new design and decide what to change from the findings?',
        keywords: ['usability', 'task', 'observe', 'participant', 'evidence', 'iteration', 'measure']
      },
      {
        category: 'Design Systems',
        question: 'How would you keep a product experience consistent while still handling different user needs and devices?',
        keywords: ['design system', 'component', 'consistency', 'responsive', 'user', 'prototype', 'feedback']
      }
    ]
  },
  'Data Analyst': {
    focus: 'SQL, data quality, statistics, visualization and communicating findings',
    scenarios: [
      {
        category: 'SQL and DBMS',
        question: 'How would you use SQL to compare monthly sales across regions while avoiding duplicate counts?',
        keywords: ['sql', 'join', 'group by', 'aggregate', 'duplicate', 'filter', 'validation']
      },
      {
        category: 'Data Analysis',
        question: 'A dataset contains missing and inconsistent values. How would you assess and clean it before analysis?',
        keywords: ['data quality', 'missing', 'clean', 'validation', 'bias', 'document', 'python']
      },
      {
        category: 'Statistics',
        question: 'How would you decide whether a change in a business metric is meaningful rather than normal variation?',
        keywords: ['statistics', 'sample', 'variation', 'baseline', 'hypothesis', 'confidence', 'bias']
      },
      {
        category: 'Data Visualization',
        question: 'How would you select a chart for comparing trends across several groups and explain the result to a non-technical audience?',
        keywords: ['chart', 'visualization', 'trend', 'comparison', 'audience', 'context', 'insight']
      },
      {
        category: 'Problem Solving',
        question: 'A dashboard metric conflicts with a source report. How would you trace and resolve the discrepancy?',
        keywords: ['sql', 'source', 'definition', 'filter', 'join', 'reconcile', 'validation']
      }
    ]
  },
  'Software Developer': {
    focus: 'programming fundamentals, data structures, APIs, testing and maintainable design',
    scenarios: [
      {
        category: 'Problem Solving',
        question: 'How would you break down an ambiguous feature request into a small, testable implementation?',
        keywords: ['requirement', 'clarify', 'design', 'edge case', 'test', 'iterate', 'tradeoff']
      },
      {
        category: 'Data Structures',
        question: 'How would you choose a data structure for fast repeated lookups, and how would you explain its complexity?',
        keywords: ['data structure', 'hash', 'lookup', 'complexity', 'time', 'space', 'tradeoff']
      },
      {
        category: 'Programming Fundamentals',
        question: 'How would you design and test a function that validates untrusted input and returns useful errors?',
        keywords: ['function', 'validation', 'edge case', 'error', 'test', 'input', 'return']
      },
      {
        category: 'APIs',
        question: 'What would you consider when designing an API endpoint that creates and retrieves user-owned records?',
        keywords: ['api', 'http', 'authentication', 'authorization', 'validation', 'database', 'status']
      },
      {
        category: 'Testing',
        question: 'How would you debug a defect that cannot be reproduced consistently and prevent it from returning?',
        keywords: ['reproduce', 'logs', 'test', 'edge case', 'root cause', 'regression', 'measure']
      }
    ]
  }
};

const ROLE_NAMES = Object.keys(ROLE_INTERVIEWS);

function forRole(role, question, index) {
  const interview = ROLE_INTERVIEWS[role];
  if (!interview || index >= interview.scenarios.length) return question;
  const scenario = interview.scenarios[index];
  return {
    ...question,
    category: scenario.category,
    question: scenario.question,
    keywords: scenario.keywords
  };
}

module.exports = { ROLE_INTERVIEWS, ROLE_NAMES, forRole };
