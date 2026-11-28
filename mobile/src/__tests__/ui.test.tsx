import { render, fireEvent } from '@testing-library/react-native';
import { Button, OptionPicker, TextField } from '../components/ui';

describe('UI Foundation Components & Typography', () => {
  it('Button disables presses when loading or disabled', async () => {
    const onPress = jest.fn();
    const { getByRole, rerender } = await render(
      <Button label="Submit" onPress={onPress} loading />
    );

    const btn = getByRole('button', { name: 'Submit' });
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();

    await rerender(<Button label="Submit" onPress={onPress} disabled />);
    await fireEvent.press(getByRole('button', { name: 'Submit' }));
    expect(onPress).not.toHaveBeenCalled();

    await rerender(<Button label="Submit" onPress={onPress} />);
    await fireEvent.press(getByRole('button', { name: 'Submit' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('TextField displays its linked error text', async () => {
    const { getByText, getByLabelText } = await render(
      <TextField
        label="Title"
        value=""
        onChangeText={jest.fn()}
        error="Title is required."
      />
    );

    expect(getByText('Title is required.')).toBeTruthy();
    const input = getByLabelText('Title');
    expect(input.props.accessibilityHint).toBe('Title is required.');
  });

  it('OptionPicker calls onChange when selecting an option (chips and modal)', async () => {
    const onChipChange = jest.fn();
    const { getByRole, rerender, getByText } = await render(
      <OptionPicker
        mode="chips"
        value={2}
        onChange={onChipChange}
        options={[
          { value: 1, label: 'Low' },
          { value: 2, label: 'Medium' },
          { value: 3, label: 'High' },
        ]}
      />
    );

    await fireEvent.press(getByRole('button', { name: 'High' }));
    expect(onChipChange).toHaveBeenCalledWith(3);

    const onModalChange = jest.fn();
    await rerender(
      <OptionPicker
        mode="modal"
        label="Category"
        placeholder="Select a category"
        value={null}
        onChange={onModalChange}
        options={[
          { value: 'a', label: 'Roads & Potholes' },
          { value: 'b', label: 'Water Supply' },
        ]}
      />
    );

    await fireEvent.press(getByRole('button', { name: 'Category' }));
    await fireEvent.press(getByText('Water Supply'));
    expect(onModalChange).toHaveBeenCalledWith('b');
  }, 15000);

  it('defines Hindi-safe lineHeight (>= 1.4x fontSize) for every text scale token', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const twConfig = require('../../tailwind.config.js');
    const fontSize = twConfig.theme.extend.fontSize as Record<
      string,
      [string, { lineHeight: string }]
    >;

    for (const [token, [sizeStr, opts]] of Object.entries(fontSize)) {
      const size = Number.parseFloat(sizeStr);
      const lineHeight = Number.parseFloat(opts.lineHeight);
      expect(lineHeight / size).toBeGreaterThanOrEqual(1.4);
      expect(token).toBeTruthy();
    }
  });
});
