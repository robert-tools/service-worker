/**
 * 🧪 testing module
 * @version 1.0.0
 * @date 2026-12-01
 * @license MIT
 * @author Robert Willemelis <github.com/willi84>
 */
import { sample } from './index';

describe('@robert.tools/service-worker', () => {
    it('should return a service-worker string', () => {
        expect(sample('hello')).toBe('sample: hello');
    });

    it('should return a service-worker string with empty input', () => {
        expect(sample('')).toBe('sample: ');
    });
});
