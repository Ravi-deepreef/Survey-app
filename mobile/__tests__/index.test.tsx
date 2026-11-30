import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../app/index';

describe('root screen (smoke)', () => {
  it('renders the Survey heading', async () => {
    await render(<HomeScreen />);

    expect(screen.getByRole('header', { name: 'Survey' })).toBeOnTheScreen();
    expect(screen.getByText('Mobile scaffold ready')).toBeOnTheScreen();
  });
});
