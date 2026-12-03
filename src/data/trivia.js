'use strict';

/**
 * A local question bank. Keeping it in the repo means trivia works with no API
 * key and no network call, which matters on a self-hosted bot.
 * `correct` is an index into `answers`.
 */
module.exports = [
  { category: 'Geography', question: 'Which country has the most natural lakes?', answers: ['Canada', 'Russia', 'Finland', 'Brazil'], correct: 0 },
  { category: 'Geography', question: 'What is the capital of Australia?', answers: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], correct: 2 },
  { category: 'Geography', question: 'Which river runs through Cairo?', answers: ['Euphrates', 'Nile', 'Congo', 'Tigris'], correct: 1 },
  { category: 'Geography', question: 'Mount Everest sits on the border of Nepal and which country?', answers: ['India', 'Bhutan', 'China', 'Pakistan'], correct: 2 },
  { category: 'Science', question: 'What is the chemical symbol for gold?', answers: ['Go', 'Au', 'Ag', 'Gd'], correct: 1 },
  { category: 'Science', question: 'How many bones are in an adult human body?', answers: ['186', '206', '226', '246'], correct: 1 },
  { category: 'Science', question: 'Which planet has the most moons?', answers: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'], correct: 1 },
  { category: 'Science', question: 'What gas do plants absorb from the air?', answers: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], correct: 2 },
  { category: 'Science', question: 'What is the hardest natural substance?', answers: ['Quartz', 'Diamond', 'Titanium', 'Obsidian'], correct: 1 },
  { category: 'Science', question: 'Roughly how long does light take to reach Earth from the Sun?', answers: ['8 seconds', '8 minutes', '8 hours', '8 days'], correct: 1 },
  { category: 'History', question: 'In which year did the Berlin Wall fall?', answers: ['1987', '1989', '1991', '1993'], correct: 1 },
  { category: 'History', question: 'Who was the first person to walk on the Moon?', answers: ['Buzz Aldrin', 'Yuri Gagarin', 'Neil Armstrong', 'Michael Collins'], correct: 2 },
  { category: 'History', question: 'Which empire built Machu Picchu?', answers: ['Aztec', 'Maya', 'Inca', 'Olmec'], correct: 2 },
  { category: 'History', question: 'The Rosetta Stone helped decipher which writing system?', answers: ['Cuneiform', 'Hieroglyphs', 'Linear B', 'Runes'], correct: 1 },
  { category: 'Technology', question: 'What does "HTTP" stand for?', answers: ['HyperText Transfer Protocol', 'High Transfer Text Protocol', 'HyperText Transport Program', 'Host Transfer Protocol'], correct: 0 },
  { category: 'Technology', question: 'Who created the Linux kernel?', answers: ['Richard Stallman', 'Linus Torvalds', 'Ken Thompson', 'Dennis Ritchie'], correct: 1 },
  { category: 'Technology', question: 'What does "CPU" stand for?', answers: ['Central Process Unit', 'Computer Personal Unit', 'Central Processing Unit', 'Control Processing Unit'], correct: 2 },
  { category: 'Technology', question: 'Which language runs natively in a web browser?', answers: ['Python', 'JavaScript', 'Ruby', 'C#'], correct: 1 },
  { category: 'Technology', question: 'What year was the first iPhone released?', answers: ['2005', '2006', '2007', '2008'], correct: 2 },
  { category: 'Music', question: 'How many strings does a standard violin have?', answers: ['4', '5', '6', '7'], correct: 0 },
  { category: 'Music', question: 'Which band released "Dark Side of the Moon"?', answers: ['Led Zeppelin', 'Pink Floyd', 'The Who', 'Queen'], correct: 1 },
  { category: 'Music', question: 'What does "forte" mean in music?', answers: ['Slow', 'Quiet', 'Loud', 'Fast'], correct: 2 },
  { category: 'Film', question: 'Which film won Best Picture at the 2020 Oscars?', answers: ['1917', 'Joker', 'Parasite', 'Roma'], correct: 2 },
  { category: 'Film', question: 'Who directed "Jurassic Park"?', answers: ['James Cameron', 'Steven Spielberg', 'Ridley Scott', 'George Lucas'], correct: 1 },
  { category: 'Nature', question: 'What is the largest living animal?', answers: ['African elephant', 'Blue whale', 'Giraffe', 'Colossal squid'], correct: 1 },
  { category: 'Nature', question: 'How many hearts does an octopus have?', answers: ['1', '2', '3', '4'], correct: 2 },
  { category: 'Nature', question: 'Which bird cannot fly?', answers: ['Falcon', 'Penguin', 'Swift', 'Heron'], correct: 1 },
  { category: 'Sport', question: 'How many players are on a football (soccer) pitch per team?', answers: ['9', '10', '11', '12'], correct: 2 },
  { category: 'Sport', question: 'How often are the Summer Olympics held?', answers: ['Every 2 years', 'Every 3 years', 'Every 4 years', 'Every 5 years'], correct: 2 },
  { category: 'Food', question: 'What is the main ingredient in traditional guacamole?', answers: ['Avocado', 'Courgette', 'Pea', 'Broccoli'], correct: 0 },
  { category: 'Food', question: 'Which country did sushi originate in?', answers: ['China', 'Korea', 'Japan', 'Thailand'], correct: 2 },
  { category: 'Language', question: 'How many letters are in the English alphabet?', answers: ['24', '25', '26', '27'], correct: 2 },
];
