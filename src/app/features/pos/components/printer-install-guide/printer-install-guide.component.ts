import { Component, input } from '@angular/core';
import { Download, LucideAngularModule } from 'lucide-angular';
import { detectDesktopOs, qzDownloadUrl, poluxInstallerFileName, poluxInstallerUrl } from '../../utils/qz-install.util';
import { PASSPRNT_STORE_URLS, isPassPrntDevice, passPrntPlatform } from '../../utils/passprnt.util';

/**
 * Guía para instalar la impresora de tickets (QZ Tray + certificado de Pólux)
 * y qué hacer con el aviso de permiso. Se usa en el menú lateral y en el diálogo Impresoras.
 */
@Component({
  selector: 'app-printer-install-guide',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './printer-install-guide.component.html',
  styleUrl: './printer-install-guide.component.scss',
})
export class PrinterInstallGuideComponent {
  /** QZ Tray ya responde en esta PC: se omiten los pasos de instalación. */
  readonly installed = input(false);
  /** Muestra los botones de descarga al final (en el menú lateral van en las acciones del modal). */
  readonly showDownloads = input(false);

  readonly Download = Download;
  readonly os = detectDesktopOs();
  readonly installerUrl = poluxInstallerUrl(this.os);
  readonly installerFileName = poluxInstallerFileName(this.os);
  readonly downloadUrl = qzDownloadUrl(this.os);

  /** Celular o tableta: en lugar de QZ Tray se usa la app Star PassPRNT. */
  readonly passPrnt = isPassPrntDevice();
  readonly passPrntPlatform = passPrntPlatform();
  readonly passPrntUrls = PASSPRNT_STORE_URLS;
}
