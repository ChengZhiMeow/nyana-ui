import { withInstall } from '../../utils/install'

import _NyChartBrush from './NyChartBrush.vue'
import _NyLineChart from './NyLineChart.vue'

export const NyLineChart = withInstall(_NyLineChart, 'NyLineChart')
export const NyChartBrush = withInstall(_NyChartBrush, 'NyChartBrush')
