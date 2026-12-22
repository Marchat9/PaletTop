import {
  generateTeamsExcelTemplate,
  getTemplateHeaders,
  parseTeamsExcelFile,
} from './team-excel.utils';

describe('team Excel import', () => {
  // exceljs and xlsx are lazy-loaded: their first import alone takes several seconds.
  it('reads back the clubs of the downloaded template unchanged', { timeout: 60_000 }, async () => {
    const template = await generateTeamsExcelTemplate(2);
    const file = new File([await template.arrayBuffer()], 'modele.xlsx');

    const result = await parseTeamsExcelFile(file, {
      maxPlayersPerTeam: 12,
      maxTeamsPerImport: 256,
    });

    expect(result.globalError).toBeFalsy();
    expect(result.rows[0].players[0]).toEqual({
      name: 'Jean Dupont (exemple)',
      club: 'Club des Exemples',
    });
  });

  it('returns found headers when no player column is detected', { timeout: 60_000 }, async () => {
    const { utils, write } = await import('xlsx');
    const sheet = utils.aoa_to_sheet([
      ['Equipe', 'Truc'],
      ['A', 'B'],
    ]);
    const book = utils.book_new();
    utils.book_append_sheet(book, sheet, 'S');
    const data = write(book, { type: 'array', bookType: 'xlsx' });
    const file = new File([data], 'x.xlsx');

    const result = await parseTeamsExcelFile(file, {
      maxPlayersPerTeam: 12,
      maxTeamsPerImport: 256,
    });

    expect(result.globalError).toContain('Nom Joueur N');
    expect(result.foundHeaders).toEqual(['Equipe', 'Truc']);
  });

  it('shortens the names the server would refuse, and says so', { timeout: 60_000 }, async () => {
    const { utils, write } = await import('xlsx');
    const sheet = utils.aoa_to_sheet([
      getTemplateHeaders(1),
      ['A'.repeat(130), 'B'.repeat(130), 'C'.repeat(200)],
    ]);
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, sheet, 'Équipes');
    const file = new File([write(workbook, { type: 'array', bookType: 'xlsx' })], 'e.xlsx');

    const { rows } = await parseTeamsExcelFile(file, {
      maxPlayersPerTeam: 2,
      maxTeamsPerImport: 9,
    });

    expect(rows[0].name).toHaveLength(120);
    expect(rows[0].players[0].name).toHaveLength(100);
    expect(rows[0].players[0].club).toHaveLength(150);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].warnings).toHaveLength(3);
  });

  it('lists the template headers', () => {
    expect(getTemplateHeaders(2)).toEqual([
      'Nom Équipe (optionnel)',
      'Nom Joueur 1',
      'Nom Club 1',
      'Nom Joueur 2',
      'Nom Club 2',
    ]);
  });
});
