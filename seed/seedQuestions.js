// Run with: npm run seed   (safe to run many times: existing items are updated, not duplicated)
require('dotenv').config();
const mongoose = require('mongoose');
const Question = require('../models/Question');
const CodingProblem = require('../models/CodingProblem');
const PlatformSettings = require('../models/PlatformSettings');

const Q = 'Quantitative Aptitude', L = 'Logical Reasoning', V = 'Verbal Ability';
const RC = 'Read the passage: "Regular practice of mock interviews builds confidence because candidates become familiar with common questions and learn to manage nervous energy. However, practice is effective only when it is followed by honest feedback." ';

// [category, question, options, correctIndex, explanation, difficulty]
const aptitude = [
  [Q, 'What is 20% of 250?', ['40', '45', '60', '50'], 3, '20/100 x 250 = 50.'],
  [Q, 'A shirt is bought for Rs. 800 and sold at a 25% profit. What is the selling price?', ['Rs. 900', 'Rs. 1100', 'Rs. 1000', 'Rs. 1050'], 2, 'Profit = 25% of 800 = 200, so SP = 1000.'],
  [Q, 'An item bought for Rs. 500 is sold for Rs. 450. What is the loss percentage?', ['5%', '10%', '12%', '15%'], 1, 'Loss = 50; 50/500 x 100 = 10%.'],
  [Q, 'A can finish a job in 12 days and B in 24 days. Working together, how many days will they take?', ['6', '9', '10', '8'], 3, 'Combined rate = 1/12 + 1/24 = 1/8 per day, so 8 days.'],
  [Q, 'A car travels at 60 km/h for 3.5 hours. How far does it travel?', ['180 km', '240 km', '210 km', '200 km'], 2, 'Distance = speed x time = 60 x 3.5 = 210 km.'],
  [Q, 'What is the average of 10, 20, 30, 40 and 50?', ['20', '25', '35', '30'], 3, 'Sum = 150; 150/5 = 30.'],
  [Q, 'What is the simple interest on Rs. 5000 at 8% per annum for 3 years?', ['Rs. 1000', 'Rs. 1500', 'Rs. 1200', 'Rs. 1600'], 2, 'SI = P x R x T / 100 = 5000 x 8 x 3 / 100 = 1200.'],
  [Q, 'Find the next number: 2, 6, 12, 20, 30, ?', ['40', '42', '44', '48'], 1, 'Differences are 4, 6, 8, 10, so the next difference is 12: 30 + 12 = 42.'],
  [Q, 'Convert a speed of 54 km/h into m/s.', ['12 m/s', '18 m/s', '20 m/s', '15 m/s'], 3, 'Multiply by 5/18: 54 x 5/18 = 15 m/s.'],
  [Q, 'A 120 m long train crosses a pole in 6 seconds. What is its speed?', ['60 km/h', '80 km/h', '72 km/h', '90 km/h'], 2, 'Speed = 120/6 = 20 m/s = 20 x 18/5 = 72 km/h.'],
  [L, 'Find the next number: 3, 6, 12, 24, ?', ['36', '48', '42', '30'], 1, 'Each term doubles: 24 x 2 = 48.'],
  [L, 'If CAT is coded as DBU (each letter moves one place forward), how is DOG coded?', ['EPH', 'ENH', 'EOH', 'FPH'], 0, 'D->E, O->P, G->H gives EPH.'],
  [L, 'Pointing to a man, Ravi says, "He is the son of my mother\'s only brother." How is the man related to Ravi?', ['Brother', 'Nephew', 'Cousin', 'Uncle'], 2, 'Mother\'s brother\'s son is a maternal cousin.'],
  [L, 'Meena walks 5 km north, turns right and walks 3 km, then turns right again and walks 5 km. In which direction is she from the starting point?', ['West', 'North', 'East', 'South'], 2, 'After the two right turns she is 3 km east of the start.'],
  [L, 'Find the odd one out: 3, 5, 7, 9, 11', ['3', '5', '9', '11'], 2, 'All are prime numbers except 9.'],
  [L, 'A is taller than B, and B is taller than C. Who is the shortest?', ['C', 'A', 'B', 'Cannot be determined'], 0, 'A > B > C, so C is shortest.'],
  [L, 'Find the next term: 1, 4, 9, 16, 25, ?', ['30', '36', '49', '35'], 1, 'These are squares: 6 squared = 36.'],
  [L, 'In a row, P sits to the left of Q, and Q sits to the left of R. Who sits in the middle?', ['Q', 'P', 'R', 'Cannot be determined'], 0, 'The order from left to right is P, Q, R.'],
  [V, 'Choose the correct word: She ___ to college every day.', ['go', 'goes', 'going', 'gone'], 1, 'A singular subject in the simple present takes "goes".'],
  [V, 'Choose the synonym of "Benevolent".', ['Cruel', 'Lazy', 'Kind', 'Angry'], 2, 'Benevolent means well-meaning and kind.'],
  [V, 'Choose the antonym of "Scarce".', ['Rare', 'Plentiful', 'Limited', 'Few'], 1, 'Scarce means in short supply; plentiful is the opposite.'],
  [V, 'Sentence correction: "Neither of the boys have completed their homework."', ['No correction required', 'Neither of the boys have completed his homework.', 'Neither of the boys are completed their homework.', 'Neither of the boys has completed his homework.'], 3, '"Neither" is singular, so it takes "has" and "his".'],
  [V, RC + 'According to the passage, practice is effective only when it is:', ['done every day', 'followed by honest feedback', 'done with friends', 'done before sleeping'], 1, 'The passage says practice works only when followed by honest feedback.'],
  [V, RC + 'Which benefit of mock interviews does the passage mention?', ['A higher salary', 'Free certificates', 'Faster typing', 'Familiarity with common questions'], 3, 'The passage says candidates become familiar with common questions.'],
  [V, 'Choose the correct word: I have been working here ___ 2019.', ['for', 'since', 'from', 'by'], 1, '"Since" is used with a point in time.'],
  [V, 'What does the idiom "break the ice" mean?', ['Start a conversation in an awkward social situation', 'Break something frozen', 'Leave a meeting early', 'End an argument'], 0, 'It means to ease tension and start a conversation.']
].map(r => ({ roundType: 'aptitude', category: r[0], question: r[1], options: r[2], correctAnswer: r[3], explanation: r[4], difficulty: 'easy' }));

// [category, question, keywords, difficulty]
const technical = [
  ['HTML', 'What is semantic HTML? Give examples of semantic tags and why they matter.', ['header', 'footer', 'article', 'section', 'nav', 'accessibility', 'seo', 'meaning'], 'easy'],
  ['HTML', 'What is the difference between the <div> and <span> elements?', ['block', 'inline', 'container', 'line', 'width', 'group'], 'easy'],
  ['CSS', 'Explain the CSS box model.', ['content', 'padding', 'border', 'margin', 'width', 'height', 'box-sizing'], 'easy'],
  ['CSS', 'What is the difference between Flexbox and CSS Grid, and when would you use each?', ['one-dimensional', 'two-dimensional', 'row', 'column', 'layout', 'align', 'justify', 'grid'], 'medium'],
  ['JavaScript', 'What is the difference between var, let and const?', ['scope', 'block', 'function', 'hoisting', 'reassign', 'redeclare', 'constant'], 'easy'],
  ['JavaScript', 'What is a closure in JavaScript? Give a simple example.', ['function', 'scope', 'outer', 'variable', 'lexical', 'remember', 'inner'], 'medium'],
  ['Java', 'What is the difference between an abstract class and an interface in Java?', ['abstract', 'interface', 'implements', 'extends', 'multiple', 'method', 'constructor'], 'medium'],
  ['Java', 'Explain the difference between JDK, JRE and JVM.', ['jdk', 'jre', 'jvm', 'compiler', 'bytecode', 'development', 'runtime'], 'easy'],
  ['SQL', 'What is the difference between INNER JOIN and LEFT JOIN? Explain with an example.', ['inner', 'left', 'matching', 'null', 'rows', 'table', 'all'], 'medium'],
  ['SQL', 'What is the difference between WHERE and HAVING in SQL?', ['where', 'having', 'group by', 'aggregate', 'filter', 'rows', 'groups'], 'medium'],
  ['DBMS', 'What is normalization? Briefly explain 1NF, 2NF and 3NF.', ['redundancy', 'atomic', 'partial', 'transitive', 'dependency', 'key', 'anomaly'], 'medium'],
  ['DBMS', 'What are ACID properties in a database transaction?', ['atomicity', 'consistency', 'isolation', 'durability', 'transaction', 'commit', 'rollback'], 'medium'],
  ['OOP Concepts', 'Explain the four pillars of object-oriented programming.', ['encapsulation', 'abstraction', 'inheritance', 'polymorphism', 'class', 'object'], 'easy'],
  ['OOP Concepts', 'What is the difference between method overloading and method overriding?', ['overloading', 'overriding', 'compile', 'runtime', 'parameters', 'subclass', 'same name'], 'medium'],
  ['Data Structures Basics', 'What is the difference between an array and a linked list?', ['array', 'linked list', 'contiguous', 'node', 'pointer', 'index', 'insertion', 'memory'], 'easy'],
  ['Computer Science Fundamentals', 'What is the difference between a process and a thread?', ['process', 'thread', 'memory', 'share', 'resource', 'lightweight', 'concurrent'], 'medium'],
  ['Python', 'How do Python lists and tuples differ, and when would you choose each?', ['python', 'list', 'tuple', 'mutable', 'immutable', 'sequence', 'memory'], 'easy'],
  ['Python', 'What is a generator in Python, and when can it be more useful than building a list?', ['python', 'generator', 'yield', 'iterator', 'memory', 'lazy', 'iteration'], 'medium'],
  ['JavaScript', 'How do async and await help handle asynchronous work in JavaScript?', ['javascript', 'async', 'await', 'promise', 'error', 'try', 'catch'], 'medium'],
  ['Problem Solving', 'How would you find duplicate values in an array efficiently, and what are the time and space costs?', ['array', 'set', 'hash', 'duplicate', 'time', 'space', 'complexity'], 'medium'],
  ['Project Explanation', 'Explain your academic project: its objective, the technologies you used and your own contribution.', ['objective', 'technology', 'database', 'frontend', 'backend', 'problem', 'contribution', 'result'], 'easy']
].map(r => ({ roundType: 'technical', category: r[0], question: r[1], keywords: r[2], difficulty: r[3] }));

const hr = [
  ['Self Introduction', 'Tell me about yourself.', ['education', 'skills', 'project', 'interest', 'experience', 'goal']],
  ['Strengths', 'What are your strengths?', ['strength', 'skill', 'example', 'team', 'learn', 'problem']],
  ['Weaknesses', 'What are your weaknesses?', ['weakness', 'improve', 'working on', 'learn', 'overcome', 'feedback']],
  ['Motivation', 'Why should we hire you?', ['skills', 'contribute', 'value', 'learn', 'company', 'team', 'results']],
  ['Company Fit', 'Why do you want to join our company?', ['company', 'growth', 'learn', 'culture', 'values', 'opportunity', 'contribute']],
  ['Career Goals', 'What are your career goals?', ['goal', 'learn', 'grow', 'skills', 'career', 'role', 'contribute']],
  ['Teamwork', 'Are you comfortable working in a team?', ['team', 'collaborate', 'communicate', 'share', 'example', 'support', 'project']],
  ['Pressure Handling', 'How do you handle pressure?', ['prioritize', 'plan', 'calm', 'deadline', 'time', 'break', 'focus', 'example']],
  ['Academic Project', 'Explain your academic project.', ['project', 'objective', 'technology', 'role', 'challenge', 'result', 'learned']],
  ['Motivation', 'What motivates you?', ['learning', 'challenge', 'growth', 'achievement', 'impact', 'goal', 'team']],
  ['Feedback', 'How do you handle criticism?', ['feedback', 'learn', 'improve', 'listen', 'positive', 'example', 'action']],
  ['Problem Solving', 'Describe a challenging situation you faced and how you handled it.', ['situation', 'challenge', 'action', 'result', 'learned', 'solution', 'team']],
  ['Flexibility', 'Are you willing to relocate?', ['relocate', 'flexible', 'opportunity', 'willing', 'adapt', 'family', 'growth']],
  ['Role Expectations', 'What are your expectations from this role?', ['learn', 'responsibility', 'growth', 'mentor', 'challenge', 'contribute', 'skills']],
  ['Career Goals', 'Where do you see yourself in five years?', ['years', 'grow', 'skills', 'role', 'lead', 'contribute', 'learn', 'goal']]
].map(r => ({ roundType: 'hr', category: r[0], question: r[1], keywords: r[2], difficulty: 'easy' }));

// Input format: problems that take an array read "n" on the first line and the elements on the second line.
const p = (title, description, inputDescription, outputDescription, tests, difficulty = 'easy') => ({
  slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  title, description, inputDescription, outputDescription, difficulty,
  sampleInput: tests[0][0], sampleOutput: tests[0][1],
  testCases: tests.map((t, i) => ({ input: t[0], expectedOutput: t[1], hidden: i >= 2 }))
});
const problems = [
  p('Reverse a String', 'Read a string and print it in reverse order.', 'One line containing a string (no leading or trailing spaces).', 'The reversed string.', [['hello', 'olleh'], ['JobSim', 'miSboJ'], ['a', 'a'], ['Code Test', 'tseT edoC'], ['racecar', 'racecar']]),
  p('Check Palindrome', 'Read a word and print "Yes" if it reads the same forwards and backwards (case-sensitive), otherwise print "No".', 'One line containing a word with no spaces.', 'Yes or No.', [['madam', 'Yes'], ['hello', 'No'], ['a', 'Yes'], ['abba', 'Yes'], ['abca', 'No']]),
  p('Find the Largest Number in an Array', 'Given an array of integers, print the largest element.', 'Line 1: n (number of elements). Line 2: n space-separated integers.', 'The largest integer.', [['5\n3 9 2 7 4', '9'], ['3\n-5 -2 -9', '-2'], ['1\n42', '42'], ['4\n10 10 10 10', '10'], ['6\n1 100 50 99 100 3', '100']]),
  p('Check Even or Odd', 'Read an integer and print "Even" if it is even, otherwise print "Odd".', 'One integer.', 'Even or Odd.', [['7', 'Odd'], ['10', 'Even'], ['0', 'Even'], ['-3', 'Odd'], ['1001', 'Odd']]),
  p('Sum of Array Elements', 'Given an array of integers, print the sum of all elements.', 'Line 1: n (number of elements). Line 2: n space-separated integers.', 'The sum as a single integer.', [['5\n1 2 3 4 5', '15'], ['3\n-1 -2 -3', '-6'], ['1\n7', '7'], ['4\n100 200 300 400', '1000'], ['2\n0 0', '0']]),
  p('Factorial of a Number', 'Read an integer n (0 <= n <= 12) and print n! (n factorial).', 'One integer n.', 'The factorial of n.', [['5', '120'], ['0', '1'], ['1', '1'], ['10', '3628800'], ['12', '479001600']]),
  p('Fibonacci Series', 'Read n (1 <= n <= 30) and print the first n Fibonacci numbers starting from 0, separated by single spaces.', 'One integer n.', 'The first n Fibonacci numbers on one line.', [['5', '0 1 1 2 3'], ['1', '0'], ['2', '0 1'], ['8', '0 1 1 2 3 5 8 13'], ['10', '0 1 1 2 3 5 8 13 21 34']]),
  p('Prime Number Check', 'Read an integer and print "Prime" if it is a prime number, otherwise print "Not Prime". Numbers below 2 are not prime.', 'One integer.', 'Prime or Not Prime.', [['7', 'Prime'], ['10', 'Not Prime'], ['2', 'Prime'], ['1', 'Not Prime'], ['97', 'Prime'], ['100', 'Not Prime']]),
  p('Count Vowels in a String', 'Read a string and print how many vowels (a, e, i, o, u, in either case) it contains.', 'One line containing a string.', 'The number of vowels.', [['hello world', '3'], ['JobSim', '2'], ['xyz', '0'], ['AEIOU', '5'], ['Programming Language', '7']]),
  p('Find Duplicate Elements in an Array', 'Given an array of integers, print each value that appears more than once (each only once), in ascending order, separated by spaces. Print "None" if there are no duplicates.', 'Line 1: n. Line 2: n space-separated integers.', 'Duplicate values in ascending order, or None.', [['6\n1 2 3 2 4 1', '1 2'], ['4\n5 6 7 8', 'None'], ['5\n9 9 9 9 9', '9'], ['7\n4 3 4 3 2 2 1', '2 3 4'], ['3\n-1 -1 5', '-1']], 'medium')
];

async function run() {
  if (process.env.STORAGE_MODE !== 'mongodb') {
    console.log('Question data is loaded automatically when the app starts in memory mode.');
    return;
  }
  await mongoose.connect(process.env.MONGO_URI);
  for (const q of [...aptitude, ...technical, ...hr]) {
    await Question.findOneAndUpdate({ roundType: q.roundType, question: q.question }, q, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
  }
  for (const pr of problems) await CodingProblem.findOneAndUpdate({ slug: pr.slug }, pr, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
  await PlatformSettings.get();
  console.log(`Seeded ${aptitude.length} aptitude, ${technical.length} technical, ${hr.length} HR questions and ${problems.length} coding problems.`);
  await mongoose.disconnect();
}

module.exports = { aptitude, technical, hr, problems };

if (require.main === module) {
  run().catch(e => { console.error('Seeding failed:', e.message); process.exit(1); });
}
