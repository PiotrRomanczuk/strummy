/** The channel a person chose for one kind of notification, read from real preference rows. */
import '@/tests/helpers/no-log-persist';

import { logger } from '@/lib/logger';
import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import { getDeliveryChannel, type DeliveryChannel } from './notification-helpers';

const TYPE = 'assignment_created';

describeIfRls('getDeliveryChannel', () => {
  let fx: TwoTeacherFixture;
  const ownRows = (profileId: string) =>
    fx.service.from('notification_preferences').delete().eq('profile_id', profileId);
  const choose = async (
    profile_id: string,
    delivery_channel: DeliveryChannel,
    notification_type: string = TYPE
  ) => {
    const { error } = await fx.service
      .from('notification_preferences')
      .insert({ profile_id, notification_type, delivery_channel });
    if (error) throw new Error(`notification_preferences: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);
  // A new account gets a row for every kind: start without any.
  beforeEach(async () => {
    for (const { id } of [fx.studentA1, fx.studentB1]) {
      const { error } = await ownRows(id);
      if (error) throw new Error(error.message);
    }
  });
  // The rows go with the accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each(['in_app', 'both', 'email'] as const)('is the stored one: %s', async (channel) => {
    await choose(fx.studentA1.id, channel);

    expect(await getDeliveryChannel(fx.studentA1.id, TYPE)).toBe(channel);
  });

  it('is e-mail without a row, whatever others or other kinds have', async () => {
    await choose(fx.studentB1.id, 'in_app');
    await choose(fx.studentA1.id, 'both', 'lesson_recap');

    expect(await getDeliveryChannel(fx.studentA1.id, TYPE)).toBe('email');
  });

  it('is e-mail when the row cannot be read, and the error is logged', async () => {
    await choose(fx.studentA1.id, 'in_app');
    const logged = jest.spyOn(logger, 'error').mockImplementation(() => {});
    try {
      const channel = await withFailingRequest({ table: 'notification_preferences' }, () =>
        getDeliveryChannel(fx.studentA1.id, TYPE)
      );

      expect(channel).toBe('email');
      expect(logged.mock.calls).toEqual([
        [
          '[notification-helpers] Failed to load delivery_channel preference',
          { error: 'request failed by the test', userId: fx.studentA1.id, type: TYPE },
        ],
      ]);
    } finally {
      logged.mockRestore();
    }
  });
});
