import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLD_FOLLOW_UP_THRESHOLD,
  autoTemperature,
  explainTemperature,
  isColdLead,
  isHotLead,
  leadTemperature,
  type TemperatureInput,
} from './leadTemperature.ts';

const lead = (over: Partial<TemperatureInput> = {}): TemperatureInput => ({
  status: 'CONTACTED',
  followUpCount: 0,
  ...over,
});

describe('the cold rule', () => {
  test('the threshold is the owner’s ten follow-ups', () => {
    assert.equal(COLD_FOLLOW_UP_THRESHOLD, 10);
  });

  test('nine follow-ups is not yet cold', () => {
    assert.equal(autoTemperature(lead({ followUpCount: 9 })), null);
  });

  test('the tenth turns it cold', () => {
    assert.equal(autoTemperature(lead({ followUpCount: 10 })), 'COLD');
  });

  test('past the threshold stays cold', () => {
    assert.equal(autoTemperature(lead({ followUpCount: 40 })), 'COLD');
  });

  test('an explicit No Response stage past the threshold is cold', () => {
    assert.equal(autoTemperature(lead({ status: 'NO_RESPONSE', followUpCount: 12 })), 'COLD');
  });

  test('a lead that progressed is never cold, however many calls it took', () => {
    // Fifteen calls that ended in a negotiation is the opposite of a dead
    // lead — the count alone must not condemn it.
    assert.equal(autoTemperature(lead({ status: 'NEGOTIATION', followUpCount: 15 })), 'HOT');
    assert.equal(autoTemperature(lead({ status: 'INTERESTED', followUpCount: 30 })), 'HOT');
  });

  test('a missing follow-up count is treated as zero, not as cold', () => {
    assert.equal(autoTemperature({ status: 'CONTACTED' }), null);
    assert.equal(autoTemperature(lead({ followUpCount: null })), null);
  });
});

describe('the hot rule', () => {
  test('the closing stages are hot', () => {
    assert.equal(autoTemperature(lead({ status: 'INTERESTED' })), 'HOT');
    assert.equal(autoTemperature(lead({ status: 'NEGOTIATION' })), 'HOT');
  });

  test('earlier stages are neither', () => {
    for (const status of ['ACCEPTED', 'CONTACTED', 'FOLLOW_UP', 'NO_RESPONSE']) {
      assert.equal(autoTemperature(lead({ status })), null, status);
    }
  });
});

describe('leads with no temperature at all', () => {
  test('closed leads carry none', () => {
    for (const status of ['CLOSED_WON', 'CLOSED_LOST', 'NOT_INTERESTED']) {
      assert.equal(autoTemperature(lead({ status, followUpCount: 25 })), null, status);
    }
  });

  test('unworked intake carries none', () => {
    assert.equal(autoTemperature(lead({ status: 'NEW' })), null);
    assert.equal(autoTemperature(lead({ status: 'UNASSIGNED_NO_CAPACITY' })), null);
  });
});

describe('the manual pin', () => {
  test('overrules the rule in both directions', () => {
    const pinnedCold = lead({ status: 'NEGOTIATION', temperatureOverride: 'COLD' });
    assert.deepEqual(leadTemperature(pinnedCold), { value: 'COLD', manual: true });

    const pinnedHot = lead({ followUpCount: 30, temperatureOverride: 'HOT' });
    assert.deepEqual(leadTemperature(pinnedHot), { value: 'HOT', manual: true });
  });

  test('clearing it hands the lead back to the rule', () => {
    assert.deepEqual(
      leadTemperature(lead({ status: 'NEGOTIATION', temperatureOverride: null })),
      { value: 'HOT', manual: false }
    );
  });

  test('a closed lead ignores its pin', () => {
    // Otherwise a lead pinned Hot and then lost would sit in the Hot filter
    // for good.
    assert.deepEqual(
      leadTemperature(lead({ status: 'CLOSED_LOST', temperatureOverride: 'HOT' })),
      { value: null, manual: false }
    );
  });

  test('a junk value from an old document does not become a temperature', () => {
    const rogue = { status: 'CONTACTED', temperatureOverride: 'WARM' } as unknown as TemperatureInput;
    assert.deepEqual(leadTemperature(rogue), { value: null, manual: false });
  });
});

describe('the filter predicates', () => {
  test('agree with leadTemperature', () => {
    assert.equal(isHotLead(lead({ status: 'NEGOTIATION' })), true);
    assert.equal(isColdLead(lead({ status: 'NEGOTIATION' })), false);
    assert.equal(isColdLead(lead({ followUpCount: 10 })), true);
    assert.equal(isHotLead(lead({ followUpCount: 10 })), false);
  });

  test('a lead is never both', () => {
    const inputs = [
      lead({ status: 'NEGOTIATION', followUpCount: 30 }),
      lead({ status: 'CONTACTED', followUpCount: 30 }),
      lead({ status: 'NEW' }),
      lead({ status: 'CLOSED_WON', followUpCount: 30 }),
    ];
    for (const input of inputs) {
      assert.ok(!(isHotLead(input) && isColdLead(input)), input.status);
    }
  });
});

describe('the explanation shown to the user', () => {
  test('counts down to the cold threshold', () => {
    assert.match(explainTemperature(lead({ followUpCount: 9 })), /1 more follow-up unless/);
    assert.match(explainTemperature(lead({ followUpCount: 8 })), /2 more follow-ups unless/);
  });

  test('says why a cold lead is cold, in terms the app can actually observe', () => {
    const text = explainTemperature(lead({ followUpCount: 11 }));
    assert.match(text, /11 follow-ups/);
    // Never claims to know what the client did — only what the stage says.
    assert.match(text, /stage never reached Interested/);
    assert.doesNotMatch(text, /unanswered|no response/i);
  });

  test('distinguishes a pin from the rule', () => {
    assert.match(
      explainTemperature(lead({ status: 'CONTACTED', temperatureOverride: 'HOT' })),
      /by hand/
    );
    assert.match(explainTemperature(lead({ status: 'NEGOTIATION' })), /Automatically hot/);
  });

  test('never claims an unworked or closed lead is being worked', () => {
    assert.match(explainTemperature(lead({ status: 'NEW' })), /Not worked yet/);
    assert.match(explainTemperature(lead({ status: 'CLOSED_WON' })), /no temperature/);
  });
});
