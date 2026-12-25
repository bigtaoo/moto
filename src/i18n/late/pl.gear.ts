// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Kosiarka',
  ride7: 'Wózek bagażowy',
  ride8: 'Łóżko szpitalne',
  ride9: 'Autko z wesołego miasteczka',
  ride10: 'Dmuchana kaczka',
  ride11: 'Sanie testowe',
  blurb6: 'Cztery biegi, zero osłon.',
  blurb7: 'Pożyczony z lotniska. Na zawsze.',
  blurb8: 'Koniec odwiedzin.',
  blurb9: 'W środku wciąż tkwi żeton.',
  blurb10: 'Trzymać z dala od kaktusów.',
  blurb11: 'Zbudowane na jedną ścianę. Ty kierujesz.',
  // their knacks: the name, and what it does
  kn_mow: 'Boczny wyrzut',
  kn_mow_is: 'Kto siedzi ci na ogonie, je trawę i zwalnia.',
  kn_bags: 'Zapasowe walizki',
  kn_bags_is: 'Trzy ciosy przyjmuje walizka. Spada i przewraca następnego.',
  kn_drip: 'Kroplówka',
  kn_drip_is: 'Co kilka sekund jazdy oddaje punkt życia.',
  kn_bumper: 'Gumowy pierścień',
  kn_bumper_is: 'Kto dotknie cię z boku, odlatuje.',
  kn_bounce: 'Pełna powietrza',
  kn_bounce_is: 'Odbija się nad autem, a potem znów się pompuje.',
  kn_launch: 'Katapulta',
  kn_launch_is: 'Po upadku od razu wraca do pełnej prędkości.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'klasa {c}',
  rideTop: 'Legenda',
  // a rival fell over a suitcase the player dropped
  intoBag: 'POTKNIĘCIE O TWÓJ BAGAŻ! +${n}',
};
