'use strict';
// Persistir somente os campos públicos necessários para localizar a sala.
const gradeLocal = (() => {
  const chave = 'salto:grade-publica:v1';
  function validar(info, dia) {
    if (info?.dia !== dia || !Array.isArray(info.aulas)) throw Error('Grade indisponível');
    const aulas = info.aulas.map(a => {
      if (!a || typeof a.turma !== 'string' || typeof a.sala !== 'string') throw Error('Aula inválida');
      const {turma,sala,docente,turno,inicio,fim,horario} = a;
      return {turma,sala,docente,turno,inicio,fim,horario};
    });
    return {dia,aulas,demonstracao:info.demonstracao===true};
  }
  function salvar(info,dia) {
    const registro = {...validar(info,dia), instante: Date.now()};
    try {localStorage.setItem(chave, JSON.stringify(registro));}
    catch {limpar();}
    return registro;
  }
  function limpar(){try {localStorage.removeItem(chave);} catch {}}
  function ler(dia) {
    try {
      const registro = JSON.parse(localStorage.getItem(chave));
      if (!Number.isFinite(registro?.instante) || registro.instante > Date.now()) throw Error();
      return {...validar(registro,dia), instante:registro.instante};
    } catch {limpar(); return null;}
  }
  return {salvar, ler, limpar};
})();
