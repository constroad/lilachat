import { describe, expect, it, vi } from 'vitest';
import { answerOutside, buttonsOf, createQuestions, layoutOf } from './questions';

/** José 16/12: the app's questions wear the prototype's card, not Android's dialog. */
describe('questions', () => {
  it('a notice without buttons gets one to close it', () => {
    expect(buttonsOf(undefined)).toEqual([{ text: 'Entendido' }]);
    expect(buttonsOf([])).toEqual([{ text: 'Entendido' }]);
  });

  it('keeps every option: Android\'s dialog showed only the first three', () => {
    const buttons = ['24 horas', '7 días', '90 días', 'Nunca', 'Cancelar'].map((text) => ({ text }));
    expect(buttonsOf(buttons)).toHaveLength(5);
  });

  it('«Cancelar» goes last in a list and first beside its action', () => {
    const cancel = { text: 'Cancelar', style: 'cancel' as const };
    const one = { text: 'Eliminar para mí' };
    const two = { text: 'Eliminar para todos' };
    expect(layoutOf([cancel, one, two])).toEqual({ stacked: true, buttons: [one, two, cancel] });
    const short = { text: 'Eliminar' };
    expect(layoutOf([short, cancel])).toEqual({ stacked: false, buttons: [cancel, short] });
  });

  it('two long labels stack instead of breaking in two lines', () => {
    const buttons = [{ text: 'Seguir llenando el formulario' }, { text: 'Descartar el formulario' }];
    expect(layoutOf(buttons).stacked).toBe(true);
  });

  it('the newest question is the one shown, and answering it gives the turn back', () => {
    // Arrange
    const questions = createQuestions();
    questions.ask({ title: 'A' });
    questions.ask({ title: 'B' });
    expect(questions.current()?.title).toBe('B');
    // Act
    questions.answer(questions.current()!.id, undefined);
    // Assert
    expect(questions.current()?.title).toBe('A');
  });

  it('closes before acting, so the action can ask something else', () => {
    // Arrange
    const questions = createQuestions();
    const button = { text: 'Sí', onPress: () => questions.ask({ title: '¿Seguro?' }) };
    questions.ask({ title: '¿Borrar?', buttons: [button] });
    // Act
    questions.answer(questions.current()!.id, button);
    // Assert
    expect(questions.current()?.title).toBe('¿Seguro?');
  });

  it('a second tap on an answered question does nothing', () => {
    // Arrange
    const questions = createQuestions();
    const onPress = vi.fn();
    questions.ask({ title: 'A', buttons: [{ text: 'Sí', onPress }] });
    const { id, buttons } = questions.current()!;
    // Act
    questions.answer(id, buttons![0]);
    questions.answer(id, buttons![0]);
    // Assert
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('tells whoever draws it, until it leaves', () => {
    const questions = createQuestions();
    const seen = vi.fn();
    const leave = questions.subscribe(seen);
    questions.ask({ title: 'A' });
    leave();
    questions.ask({ title: 'B' });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('outside or Back answers with «Cancelar»; a notice just closes; a forced choice stays', () => {
    const cancel = { text: 'Seguir', style: 'cancel' as const };
    expect(answerOutside({ title: 'A', buttons: [cancel, { text: 'Descartar' }] })).toEqual({ closes: true, button: cancel });
    expect(answerOutside({ title: 'A' })).toEqual({ closes: true, button: { text: 'Entendido' } });
    expect(answerOutside({ title: 'A', buttons: [{ text: 'Uno' }, { text: 'Dos' }] })).toEqual({ closes: false, button: undefined });
    expect(answerOutside({ title: 'A', buttons: [{ text: 'Uno' }, { text: 'Dos' }], options: { cancelable: true } })).toEqual({ closes: true, button: undefined });
  });
});
