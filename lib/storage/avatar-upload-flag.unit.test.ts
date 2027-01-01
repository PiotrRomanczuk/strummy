import { isAvatarUploadEnabled } from './avatar-upload-flag';

const NAME = 'NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED';
const saved = process.env[NAME];
afterEach(() => {
  if (saved === undefined) delete process.env[NAME];
  else process.env[NAME] = saved;
});

describe('isAvatarUploadEnabled', () => {
  it('is on when the variable is unset', () => {
    delete process.env[NAME];
    expect(isAvatarUploadEnabled()).toBe(true);
  });

  it.each(['true', '1', ''])('stays on for %p', (value) => {
    process.env[NAME] = value;
    expect(isAvatarUploadEnabled()).toBe(true);
  });

  it('is off only for the literal "false"', () => {
    process.env[NAME] = 'false';
    expect(isAvatarUploadEnabled()).toBe(false);
  });
});
