import { Injectable } from '@angular/core';
import { MatDatepickerIntl } from '@angular/material/datepicker';

/** The labels of the calendar in French (they are the accessible names of its buttons). */
@Injectable()
export class FrenchDatepickerIntl extends MatDatepickerIntl {
  override calendarLabel = 'Calendrier';
  override openCalendarLabel = 'Ouvrir le calendrier';
  override closeCalendarLabel = 'Fermer le calendrier';
  override prevMonthLabel = 'Mois précédent';
  override nextMonthLabel = 'Mois suivant';
  override prevYearLabel = 'Année précédente';
  override nextYearLabel = 'Année suivante';
  override prevMultiYearLabel = 'Les 24 années précédentes';
  override nextMultiYearLabel = 'Les 24 années suivantes';
  override switchToMonthViewLabel = 'Choisir le jour';
  override switchToMultiYearViewLabel = 'Choisir le mois et l’année';
}
