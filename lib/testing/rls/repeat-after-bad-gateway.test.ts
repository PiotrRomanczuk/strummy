/**
 * @jest-environment node
 */
/** Only a 502 of the stack is asked again, once, and never in silence. */
import { repeatAfterBadGateway } from './repeat-after-bad-gateway';

describe('repeatAfterBadGateway', () => {
  const songs = 'http://stack.test:55321/rest/v1/songs';
  const write = { method: 'POST', body: '{}' };
  const send = jest.fn();
  const request = repeatAfterBadGateway(send, new URL('http://stack.test:55321'));
  let printed: string[];

  const answer = (...statuses: number[]) => {
    for (const status of statuses) send.mockResolvedValueOnce(new Response(null, { status }));
  };

  beforeEach(() => {
    send.mockReset();
    printed = [];
    jest.spyOn(process.stderr, 'write').mockImplementation((text) => {
      printed.push(String(text));
      return true;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('sends a dropped write once more, and prints which one without its query', async () => {
    answer(502, 201);
    expect((await request(`${songs}?select=id`, write)).status).toBe(201);
    expect(send.mock.calls).toEqual([
      [`${songs}?select=id`, write],
      [`${songs}?select=id`, write],
    ]);
    expect(printed).toEqual(['502 from the gateway, sent once more: POST /rest/v1/songs\n']);
  });

  it('shows the 502 of a service that stays down', async () => {
    answer(502, 502);
    expect((await request(songs)).status).toBe(502);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['any other answer', songs, 500],
    ['a 502 of another service', 'http://invoices.test/rest/v1/songs', 502],
    ['a Request, which can be read only once', new Request(songs, write), 502],
  ])('leaves alone %s', async (_what, input, status) => {
    answer(status);
    expect((await request(input)).status).toBe(status);
    expect(send).toHaveBeenCalledTimes(1);
    expect(printed).toEqual([]);
  });
});
