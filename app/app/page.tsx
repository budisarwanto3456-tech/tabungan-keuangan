import type {Metadata} from 'next';
import Workspace from '../workspace';

export const metadata:Metadata={title:'Finora — Personal Finance',robots:{index:false,follow:false}};
export default function AppPage(){return <Workspace/>}
