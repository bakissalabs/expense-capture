import { render, screen, userEvent } from '@testing-library/react-native';

import { Banner, Button, Field } from '../ui/components';

describe('components', () => {
  it('shows a field error and reads it to screen readers', async () => {
    await render(<Field label="Total paid" value="douze" error="Not an amount." onChangeText={() => undefined} />);
    expect(screen.getByText('Not an amount.')).toBeTruthy();
    expect(screen.getByLabelText('Total paid').props.accessibilityHint).toBe('Not an amount.');
  });

  it('does not fire a busy button', async () => {
    const onPress = jest.fn();
    await render(<Button label="Confirm" busy onPress={onPress} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Confirm' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('announces a warning', async () => {
    await render(<Banner tone="warning">Check the amount paid.</Banner>);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
