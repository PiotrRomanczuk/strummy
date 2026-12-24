import {
	checkAccountLockout,
	incrementFailedAttempts,
	resetFailedAttempts,
	MAX_FAILED_ATTEMPTS,
	LOCKOUT_DURATION_MS,
} from './account-lockout';

const mockSelect = jest.fn();
const mockUpdate = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
	createAdminClient: () => ({
		from: jest.fn(() => ({
			select: mockSelect,
			update: mockUpdate,
		})),
	}),
}));

// Build fluent chain mocks
function setupSelectChain(data: Record<string, unknown> | null, error: unknown = null) {
	mockSingle.mockReturnValue(Promise.resolve({ data, error }));
	mockEq.mockReturnValue({ single: mockSingle });
	mockSelect.mockReturnValue({ eq: mockEq });
}

/** `written`: the rows each `.select()` after an update answers with; the last one repeats. */
function setupUpdateChain(written: Array<Array<{ id: string }>> = [[{ id: 'p1' }]]) {
	const updateEq = jest.fn();
	let write = 0;
	const chain = {
		eq: updateEq,
		is: updateEq,
		select: async () => ({ data: written[Math.min(write++, written.length - 1)], error: null }),
		then: (resolve: (value: { error: null }) => void) => resolve({ error: null }),
	};
	updateEq.mockReturnValue(chain);
	mockUpdate.mockReturnValue(chain);
	return updateEq;
}

describe('account-lockout', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	describe('constants', () => {
		it('should have MAX_FAILED_ATTEMPTS = 5', () => {
			expect(MAX_FAILED_ATTEMPTS).toBe(5);
		});

		it('should have LOCKOUT_DURATION_MS = 30 minutes', () => {
			expect(LOCKOUT_DURATION_MS).toBe(30 * 60 * 1000);
		});
	});

	describe('checkAccountLockout', () => {
		it('should return not locked when no profile found', async () => {
			setupSelectChain(null, { message: 'not found' });

			const result = await checkAccountLockout('test@example.com');
			expect(result.locked).toBe(false);
		});

		it('should return not locked when locked_until is null', async () => {
			setupSelectChain({ locked_until: null });

			const result = await checkAccountLockout('test@example.com');
			expect(result.locked).toBe(false);
		});

		it('should return locked when locked_until is in the future', async () => {
			const futureTime = new Date(Date.now() + 15 * 60 * 1000).toISOString();
			setupSelectChain({ locked_until: futureTime });

			const result = await checkAccountLockout('test@example.com');
			expect(result.locked).toBe(true);
			expect(result.retryAfterMs).toBeGreaterThan(0);
		});

		it('should reset attempts when lock has expired', async () => {
			const pastTime = new Date(Date.now() - 1000).toISOString();
			setupSelectChain({ locked_until: pastTime });
			setupUpdateChain();

			const result = await checkAccountLockout('test@example.com');
			expect(result.locked).toBe(false);
		});
	});

	describe('incrementFailedAttempts', () => {
		it('should not throw when profile not found', async () => {
			setupSelectChain(null, { message: 'not found' });

			await expect(incrementFailedAttempts('test@example.com')).resolves.not.toThrow();
		});

		it('should increment the count', async () => {
			setupSelectChain({ failed_login_attempts: 2 });
			const updateEq = setupUpdateChain();

			await incrementFailedAttempts('test@example.com');

			expect(mockUpdate).toHaveBeenCalledWith(
				expect.objectContaining({ failed_login_attempts: 3 })
			);
			expect(updateEq).toHaveBeenCalled();
		});

		it('should set locked_until when reaching max attempts', async () => {
			const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
			setupSelectChain({ failed_login_attempts: MAX_FAILED_ATTEMPTS - 1 });
			setupUpdateChain();

			await incrementFailedAttempts('test@example.com');

			expect(mockUpdate).toHaveBeenCalledWith(
				expect.objectContaining({
					failed_login_attempts: MAX_FAILED_ATTEMPTS,
					locked_until: expect.any(String),
				})
			);
			// The lock is worth a log line; whose account it was is not (backend rule 25).
			const logged = JSON.stringify(consoleSpy.mock.calls);
			expect(logged).toContain('Account locked');
			expect(logged).not.toContain('test@example.com');
			consoleSpy.mockRestore();
		});

		it('counts on the new number when another attempt was counted in between', async () => {
			setupSelectChain({ failed_login_attempts: 2 });
			mockSingle
				.mockResolvedValueOnce({ data: { failed_login_attempts: 2 }, error: null })
				.mockResolvedValueOnce({ data: { failed_login_attempts: 3 }, error: null });
			const updateEq = setupUpdateChain([[], [{ id: 'p1' }]]);

			await incrementFailedAttempts('test@example.com');

			expect(mockUpdate.mock.calls).toEqual([
				[{ failed_login_attempts: 3 }],
				[{ failed_login_attempts: 4 }],
			]);
			expect(updateEq).toHaveBeenCalledWith('failed_login_attempts', 2);
			expect(updateEq).toHaveBeenCalledWith('failed_login_attempts', 3);
		});

		it('locks again when an old lock has run out but was never cleared', async () => {
			const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
			const lockedUntil = new Date(Date.now() - 1000).toISOString();
			setupSelectChain({ failed_login_attempts: MAX_FAILED_ATTEMPTS, locked_until: lockedUntil });
			setupUpdateChain();

			await incrementFailedAttempts('test@example.com');

			const [written] = mockUpdate.mock.calls[0] as [{ locked_until: string }];
			expect(Date.parse(written.locked_until)).toBeGreaterThan(Date.now());
			consoleSpy.mockRestore();
		});

		it('does not repeat for ever when the write never goes through', async () => {
			setupSelectChain({ failed_login_attempts: 1 });
			setupUpdateChain([[]]);

			await incrementFailedAttempts('test@example.com');

			expect(mockUpdate).toHaveBeenCalledTimes(MAX_FAILED_ATTEMPTS + 1);
		});
	});

	describe('resetFailedAttempts', () => {
		it('should reset count and lock', async () => {
			const updateEq = setupUpdateChain();

			await resetFailedAttempts('test@example.com');

			expect(mockUpdate).toHaveBeenCalledWith({
				failed_login_attempts: 0,
				locked_until: null,
			});
			expect(updateEq).toHaveBeenCalled();
		});
	});
});
