// Static descriptions of the four job roles. Question counts come from MongoDB.
const ROLES = [
  {
    slug: 'frontend-developer',
    title: 'Frontend Developer',
    icon: 'layout-dashboard',
    difficulty: 'Beginner',
    description:
      'Build the pages people see and use. You will be tested on HTML structure, CSS layout and everyday JavaScript.',
    skills: ['HTML5', 'CSS3', 'JavaScript', 'Responsive design', 'DOM']
  },
  {
    slug: 'ui-ux-designer',
    title: 'UI/UX Designer',
    icon: 'pen-tool',
    difficulty: 'Beginner',
    description:
      'Design products that are easy and pleasant to use. Questions cover research, usability, accessibility and design thinking.',
    skills: ['User research', 'Wireframing', 'Usability', 'Accessibility', 'Figma']
  },
  {
    slug: 'data-analyst',
    title: 'Data Analyst',
    icon: 'database',
    difficulty: 'Intermediate',
    description:
      'Turn raw data into decisions. Expect questions on SQL, statistics, data cleaning and choosing the right chart.',
    skills: ['SQL', 'Statistics', 'Data cleaning', 'Visualization', 'Python (pandas)']
  },
  {
    slug: 'java-developer',
    title: 'Java Developer',
    icon: 'coffee',
    difficulty: 'Intermediate',
    description:
      'Write reliable back-end code. Questions cover core Java syntax, object-oriented design, collections and exceptions.',
    skills: ['Core Java', 'OOP', 'Collections', 'Exception handling', 'JVM basics']
  }
];

const bySlug = (slug) => ROLES.find((r) => r.slug === slug);

module.exports = { ROLES, bySlug };
