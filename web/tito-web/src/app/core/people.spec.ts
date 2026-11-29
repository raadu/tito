import { initials, matchesPerson } from './people';

describe('initials', () => {
  it('takes the first letter of the first two names', () => {
    expect(initials('Abdul Basit')).toBe('AB');
    expect(initials('  abdul   basit khan ')).toBe('AB');
    expect(initials('Cher')).toBe('C');
  });
});

describe('matchesPerson', () => {
  it('matches names and IDs, with or without the "ID" prefix', () => {
    expect(matchesPerson('', 'Erik Lindqvist', 'EMP-009')).toBe(true);
    expect(matchesPerson('lindq', 'Erik Lindqvist', 'EMP-009')).toBe(true);
    expect(matchesPerson('EMP-009', 'Erik Lindqvist', 'EMP-009')).toBe(true);
    expect(matchesPerson('  id  emp-009 ', 'Erik Lindqvist', 'EMP-009')).toBe(true);
    expect(matchesPerson('Idris', 'Idris Khan', 'EMP-010')).toBe(true);
    expect(matchesPerson('EMP-010', 'Erik Lindqvist', 'EMP-009')).toBe(false);
  });
});
