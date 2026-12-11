import type { Dict } from '../index'

/** Text of the notifications the phone shows. */
export const notify: Dict = {
  en: {
    task: 'Task due now',
    event: 'Today',
    eventAt: 'At {time}',
    billToday: 'Due today · {amount}',
    billIn_one: 'Due tomorrow · {amount}',
    billIn_other: 'Due in {n} days · {amount}',
    carIn_one: 'Expires tomorrow',
    carIn_other: 'Expires in {n} days',
    carToday: 'Expires today',
    goal: 'One week left to reach {amount}',
    trip: 'You leave tomorrow. Check the packing list.',
  },
  ro: {
    task: 'Sarcină scadentă acum',
    event: 'Azi',
    eventAt: 'La {time}',
    billToday: 'Scadent azi · {amount}',
    billIn_one: 'Scadent mâine · {amount}',
    billIn_few: 'Scadent peste {n} zile · {amount}',
    billIn_other: 'Scadent peste {n} de zile · {amount}',
    carIn_one: 'Expiră mâine',
    carIn_few: 'Expiră peste {n} zile',
    carIn_other: 'Expiră peste {n} de zile',
    carToday: 'Expiră azi',
    goal: 'Mai e o săptămână până la {amount}',
    trip: 'Pleci mâine. Verifică lista de bagaje.',
  },
}
