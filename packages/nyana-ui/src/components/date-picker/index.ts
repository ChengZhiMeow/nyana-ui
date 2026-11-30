import { withInstall } from '../../utils/install'

import _NyDatePicker from './NyDatePicker.vue'
import _NyDateRangePicker from './NyDateRangePicker.vue'
import _NyDateTimePicker from './NyDateTimePicker.vue'

export const NyDatePicker = withInstall(_NyDatePicker, 'NyDatePicker')
export const NyDateRangePicker = withInstall(_NyDateRangePicker, 'NyDateRangePicker')
export const NyDateTimePicker = withInstall(_NyDateTimePicker, 'NyDateTimePicker')
