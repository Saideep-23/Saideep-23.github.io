export type Screen = 'reading' | 'chat' | 'chaos' | 'masters' | 'tests';
export type Stop = { label: string; when: string; place: string; title: string; text: string; screen?: Screen };

// the journey, left to right, oldest first
export const stops: Stop[] = [
  {
    label: 'Start',
    when: '',
    place: '',
    title: 'I’m Sai. I build software, then I try to break it.',
    text: 'Bengaluru to Dublin, with a stop for each place I’ve worked or studied. Scroll to set off.',
  },
  {
    label: 'GiftoLexia',
    when: '2023 to 2024',
    place: 'GiftoLexia',
    title: 'An app that listens to children read',
    text: 'It turns a recording into text, then scores how accurately and smoothly the child read. It helps spot dyslexia early.',
    screen: 'reading',
  },
  {
    label: 'IBM',
    when: 'Summer 2024',
    place: 'IBM',
    title: 'An HR assistant that answers staff questions',
    text: 'Ask about leave, policy or your first week. I also worked on a tool that scores AI answers.',
    screen: 'chat',
  },
  {
    label: 'IISc',
    when: '2024 to 2025',
    place: 'Indian Institute of Science',
    title: 'Solving huge sets of equations faster',
    text: 'I tested different ways to do it, in a lab that studies chaos.',
    screen: 'chaos',
  },
  {
    label: 'The move',
    when: 'September 2025',
    place: '',
    title: 'Then I moved to Dublin.',
    text: 'I came for a master’s at UCD.',
  },
  {
    label: 'UCD',
    when: '2025 to 2026',
    place: 'University College Dublin',
    title: 'A master’s in computer science',
    text: 'A year of databases, cloud computing and AI. Four of us built a healthcare platform, and I made the patient records part.',
    screen: 'masters',
  },
  {
    label: 'Adaptemy',
    when: 'Since June 2026',
    place: 'Adaptemy',
    title: 'Now I test learning software',
    text: 'I joined as an intern and stayed on as a Technical QA Engineer.',
    screen: 'tests',
  },
];

// published in August 2025, so it sits between IISc and UCD in the list
export const paper = {
  when: 'August 2025',
  place: 'Published paper',
  title: 'An AI that tests your code',
  text: 'Several AI agents check a piece of code, write tests to find its errors, then explain how to fix them. I’m the first of five authors.',
  link: 'https://doi.org/10.1201/9781003685876-4',
};

export const linkedin = 'https://www.linkedin.com/in/saideep-k/';
export const github = 'https://github.com/Saideep-23';

// both show on the boarding pass; empty one to hide it
export const email: string = 'saideepk03@gmail.com';
export const resume: string = '/sai-deep-k-resume.pdf';
